package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.auditoria.Auditoria;
import com.smartpark.parqueo.auditoria.Auditoria.Origen;
import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.mapa.MapaService;
import com.smartpark.parqueo.mensualidades.Coberturas;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class ReservasService {

    private final JdbcClient db;
    private final TransactionTemplate transaccion;
    private final EstanciasService estancias;
    private final Puestos puestos;
    private final MapaService mapa;
    private final Tarifas tarifas;
    private final Coberturas mensualidades;
    private final Auditoria auditoria;

    ReservasService(
            JdbcClient db,
            TransactionTemplate transaccion,
            EstanciasService estancias,
            Puestos puestos,
            MapaService mapa,
            Tarifas tarifas,
            Coberturas mensualidades,
            Auditoria auditoria) {
        this.db = db;
        this.transaccion = transaccion;
        this.estancias = estancias;
        this.puestos = puestos;
        this.mapa = mapa;
        this.tarifas = tarifas;
        this.mensualidades = mensualidades;
        this.auditoria = auditoria;
    }

    /**
     * RF-05: reserves the nearest free spot to the chosen block. The attendant is null
     * when the driver chooses.
     */
    VistaEstancia elegirDestino(UUID id, UUID idZona, Encargado encargado) {
        var cercanos = mapa.puestosPorCercania(idZona);
        if (cercanos.isEmpty()) throw ErrorApi.datosInvalidos("Destino no válido");

        boolean asignado = transaccion.execute(estado -> {
            var estancia = estancias.bloquear(id);
            if (!estancia.esperaDestino()) {
                throw ErrorApi.conflicto("La solicitud ya no admite elegir destino");
            }
            var idPuesto = puestos.reservarPrimeroLibre(cercanos);
            if (idPuesto.isEmpty()) {
                estancias.cancelar(estancia, MotivoCierre.PARQUEADERO_LLENO);
                return false;
            }
            db.sql("""
                            UPDATE estancia SET id_zona_destino = :zona, id_puesto_asignado = :puesto,
                              fecha_limite_confirmacion = :limite
                            WHERE id_estancia = :id""")
                    .param("zona", idZona)
                    .param("puesto", idPuesto.get())
                    .param("limite", Tiempo.parametro(limiteReserva()))
                    .param("id", id)
                    .update();
            if (encargado != null) {
                // RN-09: the driver has no phone or connection.
                auditoria.estancia("ASIGNACION_DESDE_PANEL", id, Origen.ENCARGADO, encargado, null);
            }
            return true;
        });
        // Thrown after the commit: the closed request has to stay closed (RF-06).
        if (!asignado) throw MotivoCierre.PARQUEADERO_LLENO.comoConflicto();
        return estancias.ver(id);
    }

    /** RF-08: the gate went up, so the vehicle is inside. */
    VistaEstancia registrarIngreso(UUID id, Encargado encargado) {
        boolean ingreso = transaccion.execute(estado -> {
            var estancia = estancias.bloquear(id);
            var limite = estancia.fechaLimiteConfirmacion();
            if (estancia.estado() != EstadoEstancia.SOLICITADA || limite == null) {
                throw ErrorApi.conflicto("La estancia no tiene un ingreso pendiente");
            }
            var ahora = Tiempo.ahora();
            if (!limite.isAfter(ahora)) {
                estancias.cancelar(estancia, MotivoCierre.RESERVA_CANCELADA);
                return false;
            }
            db.sql("""
                            UPDATE estancia SET estado = 'ACTIVA', fecha_hora_ingreso = :ahora, es_mensual = :mensual
                            WHERE id_estancia = :id""")
                    .param("ahora", Tiempo.parametro(ahora))
                    .param("mensual", mensualidades.cubre(estancia.idVehiculo(), ahora))
                    .param("id", id)
                    .update();
            auditoria.estancia("INGRESO_TALANQUERA", id, Origen.SIMULADO, encargado, null);
            return true;
        });
        if (!ingreso) throw MotivoCierre.RESERVA_CANCELADA.comoConflicto();
        return estancias.ver(id);
    }

    /** RN-05: cancels reservations whose vehicle never came in. */
    void cancelarVencidas() {
        transaccion.executeWithoutResult(estado -> {
            var vencidas = db.sql("""
                            SELECT * FROM estancia
                            WHERE estado = 'SOLICITADA' AND fecha_limite_confirmacion < :ahora
                            FOR UPDATE SKIP LOCKED""")
                    .param("ahora", Tiempo.parametro(Tiempo.ahora()))
                    .query(Estancia::leer)
                    .list();
            for (var estancia : vencidas) {
                estancias.cancelar(estancia, MotivoCierre.RESERVA_CANCELADA);
                auditoria.estancia("RESERVA_CANCELADA", estancia.idEstancia(), Origen.SISTEMA, null, null);
            }
        });
    }

    /** Nearest free spot to the block, in the caller's transaction. */
    Optional<UUID> reservarCercano(UUID idZona) {
        return puestos.reservarPrimeroLibre(mapa.puestosPorCercania(idZona));
    }

    /** The reservation time counts from the assignment (RF-17). */
    Instant limiteReserva() {
        return Tiempo.ahora().plus(Duration.ofMinutes(tarifas.vigente().minutosReserva()));
    }
}
