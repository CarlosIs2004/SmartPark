package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.auditoria.Auditoria;
import com.smartpark.parqueo.auditoria.Auditoria.Origen;
import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.mapa.EstadoPuesto;
import com.smartpark.parqueo.mapa.Puesto;
import java.math.BigDecimal;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class OcupacionService {

    /** What the driver app needs to enable «Estacioné aquí». */
    record EstadoUbicacion(
            String puesto,
            boolean puedeConfirmar,
            int segundosRequeridos,
            Ubicacion.Motivo motivo,
            BigDecimal distanciaM,
            long segundosQuieto) {}

    private final JdbcClient db;
    private final TransactionTemplate transaccion;
    private final EstanciasService estancias;
    private final Puestos puestos;
    private final Auditoria auditoria;

    OcupacionService(
            JdbcClient db,
            TransactionTemplate transaccion,
            EstanciasService estancias,
            Puestos puestos,
            Auditoria auditoria) {
        this.db = db;
        this.transaccion = transaccion;
        this.estancias = estancias;
        this.puestos = puestos;
        this.auditoria = auditoria;
    }

    /** Stores the reading and says whether «Estacioné aquí» can be enabled. */
    EstadoUbicacion registrarUbicacion(UUID id, Ubicacion.Lectura lectura, String codigo) {
        return transaccion.execute(estado -> {
            var estancia = bloquearPendiente(id);
            var puesto = buscarPuesto(estancia, codigo);
            var ahora = Tiempo.ahora();
            var ubicacion = Ubicacion.siguiente(ubicacion(id), lectura, ahora);
            guardar(id, ubicacion);
            var evaluacion = Ubicacion.evaluar(ubicacion, puesto, ahora);
            return new EstadoUbicacion(
                    puesto.codigo(),
                    evaluacion.motivo() == null,
                    Ubicacion.SEGUNDOS_QUIETO,
                    evaluacion.motivo(),
                    evaluacion.distanciaM(),
                    evaluacion.segundosQuieto());
        });
    }

    /** RF-16 and RF-18: «Estacioné aquí», in the assigned spot or another one. */
    VistaEstancia confirmar(UUID id, String codigo) {
        ErrorApi rechazo = transaccion.execute(estado -> intentarConfirmar(id, codigo));
        // Thrown after the commit: the alert and the expiry have to be kept.
        if (rechazo != null) throw rechazo;
        return estancias.ver(id);
    }

    /** Null when the occupation was confirmed. */
    private ErrorApi intentarConfirmar(UUID id, String codigo) {
        var estancia = bloquearPendiente(id);
        // Null while a report holds the spot (RN-12).
        var limite = estancia.fechaLimiteConfirmacion();
        if (limite != null && !limite.isAfter(Tiempo.ahora())) {
            marcarNoConfirmada(estancia);
            return ErrorApi.conflicto(
                    "OCUPACION_NO_CONFIRMADA", "Terminó el tiempo para confirmar; el encargado se acercará");
        }
        var puesto = buscarPuesto(estancia, codigo);
        var ubicacion = ubicacion(id);
        var motivo = Ubicacion.evaluar(ubicacion, puesto, Tiempo.ahora()).motivo();
        if (motivo != null) return ErrorApi.conflicto(motivo.name(), motivo.mensaje);

        if (!ocupar(estancia, puesto.idPuesto(), false)) {
            alertar(id, puesto.idPuesto(), "PUESTO_NO_DISPONIBLE");
            return Puestos.noDisponible();
        }
        db.sql("""
                        INSERT INTO confirmacion_ocupacion
                          (id_estancia, id_puesto, metodo, precision_m, dentro_radio)
                        VALUES (:id, :puesto, 'UBICACION', :precision, TRUE)""")
                .param("id", id)
                .param("puesto", puesto.idPuesto())
                .param("precision", ubicacion.precisionM())
                .update();
        auditoria.estancia(
                "CONFIRMACION_OCUPACION",
                id,
                Origen.CONDUCTOR,
                null,
                "Puesto " + puesto.codigo() + ", ubicación simulada");
        return null;
    }

    /** RN-01 and RN-04: the attendant checked the vehicle at the spot. */
    VistaEstancia confirmarManual(UUID id, String codigo, Encargado encargado) {
        transaccion.executeWithoutResult(estado -> {
            var estancia = estancias.bloquearDentro(id);
            var puesto = puestos.porCodigo(codigo);
            if (!ocupar(estancia, puesto.idPuesto(), true)) throw Puestos.noDisponible();
            db.sql("""
                            INSERT INTO confirmacion_ocupacion (id_estancia, id_puesto, metodo)
                            VALUES (:id, :puesto, 'MANUAL')""")
                    .param("id", id)
                    .param("puesto", puesto.idPuesto())
                    .update();
            estancias.resolverUbicacion(id, "Puesto " + puesto.codigo() + " confirmado por el encargado");
            auditoria.estancia(
                    "CONFIRMACION_MANUAL", id, Origen.ENCARGADO, encargado, "Puesto " + puesto.codigo());
        });
        return estancias.ver(id);
    }

    /** RF-17: frees the spots nobody confirmed in time. */
    void liberarNoConfirmadas() {
        transaccion.executeWithoutResult(estado -> db.sql("""
                        SELECT * FROM estancia
                        WHERE estado IN ('ACTIVA', 'PAGADA') AND ocupacion = 'PENDIENTE'
                          AND fecha_limite_confirmacion < :ahora
                        FOR UPDATE SKIP LOCKED""")
                .param("ahora", Tiempo.parametro(Tiempo.ahora()))
                .query(Estancia::leer)
                .list()
                .forEach(this::marcarNoConfirmada));
    }

    private Estancia bloquearPendiente(UUID id) {
        var estancia = estancias.bloquear(id);
        if (estancia.estado() != EstadoEstancia.ACTIVA || estancia.ocupacion() != EstadoOcupacion.PENDIENTE) {
            throw ErrorApi.conflicto("La estancia no espera una confirmación");
        }
        return estancia;
    }

    /** Spot marked on the map; the assigned one when missing (RF-18). */
    private Puesto buscarPuesto(Estancia estancia, String codigo) {
        return codigo == null || codigo.isEmpty()
                ? puestos.porId(estancia.idPuestoAsignado())
                : puestos.porCodigo(codigo);
    }

    private Ubicacion ubicacion(UUID id) {
        return db.sql("SELECT * FROM ubicacion_temporal WHERE id_estancia = :id")
                .param("id", id)
                .query((fila, n) -> new Ubicacion(
                        fila.getBigDecimal("referencia_x"),
                        fila.getBigDecimal("referencia_y"),
                        Tiempo.leer(fila, "estable_desde"),
                        fila.getBigDecimal("ultima_x"),
                        fila.getBigDecimal("ultima_y"),
                        fila.getBigDecimal("precision_m"),
                        Tiempo.leer(fila, "ultima_lectura")))
                .optional()
                .orElse(null);
    }

    private void guardar(UUID id, Ubicacion ubicacion) {
        db.sql("""
                        INSERT INTO ubicacion_temporal (id_estancia, referencia_x, referencia_y,
                          estable_desde, ultima_x, ultima_y, precision_m, ultima_lectura)
                        VALUES (:id, :refX, :refY, :desde, :x, :y, :precision, :lectura)
                        ON CONFLICT (id_estancia) DO UPDATE SET
                          referencia_x = EXCLUDED.referencia_x, referencia_y = EXCLUDED.referencia_y,
                          estable_desde = EXCLUDED.estable_desde, ultima_x = EXCLUDED.ultima_x,
                          ultima_y = EXCLUDED.ultima_y, precision_m = EXCLUDED.precision_m,
                          ultima_lectura = EXCLUDED.ultima_lectura""")
                .param("id", id)
                .param("refX", ubicacion.referenciaX())
                .param("refY", ubicacion.referenciaY())
                .param("desde", Tiempo.parametro(ubicacion.estableDesde()))
                .param("x", ubicacion.ultimaX())
                .param("y", ubicacion.ultimaY())
                .param("precision", ubicacion.precisionM())
                .param("lectura", Tiempo.parametro(ubicacion.ultimaLectura()))
                .update();
    }

    /**
     * Moves the stay to the spot and frees the one it held. Returns false when the spot
     * belongs to another stay. Only the attendant can also register a vehicle in a spot
     * reported as taken by an unknown one (RN-03).
     */
    private boolean ocupar(Estancia estancia, UUID idPuesto, boolean esEncargado) {
        var actual = estancia.puestoRetenido();
        if (!idPuesto.equals(actual)) {
            puestos.bloquearAsignaciones();
            var libre = esEncargado
                    ? !puestos.tieneDueno(idPuesto)
                    : puestos.porId(idPuesto).estado() == EstadoPuesto.DISPONIBLE;
            if (!libre) return false;
            if (actual != null) puestos.cambiarEstado(actual, EstadoPuesto.DISPONIBLE);
        }
        puestos.cambiarEstado(idPuesto, EstadoPuesto.OCUPADO);
        db.sql("UPDATE estancia SET id_puesto_ocupado = :puesto, ocupacion = 'CONFIRMADA' WHERE id_estancia = :id")
                .param("puesto", idPuesto)
                .param("id", estancia.idEstancia())
                .update();
        estancias.borrarUbicacion(estancia.idEstancia());
        return true;
    }

    private void marcarNoConfirmada(Estancia estancia) {
        var id = estancia.idEstancia();
        db.sql("UPDATE estancia SET ocupacion = 'NO_CONFIRMADA' WHERE id_estancia = :id")
                .param("id", id)
                .update();
        puestos.cambiarEstado(estancia.idPuestoAsignado(), EstadoPuesto.DISPONIBLE);
        estancias.borrarUbicacion(id);
        alertar(id, estancia.idPuestoAsignado(), "OCUPACION_NO_CONFIRMADA");
        auditoria.estancia("OCUPACION_NO_CONFIRMADA", id, Origen.SISTEMA, null, null);
    }

    /** Does nothing when the same alert is already pending for the attendant. */
    private void alertar(UUID id, UUID idPuesto, String tipo) {
        db.sql("""
                        INSERT INTO incidencia (id_estancia, id_puesto, tipo, origen)
                        VALUES (:id, :puesto, :tipo, 'SISTEMA') ON CONFLICT DO NOTHING""")
                .param("id", id)
                .param("puesto", idPuesto)
                .param("tipo", tipo)
                .update();
    }
}
