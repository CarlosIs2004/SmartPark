package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.acceso.TokenQr;
import com.smartpark.parqueo.auditoria.Auditoria;
import com.smartpark.parqueo.auditoria.Auditoria.Origen;
import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.mapa.EstadoPuesto;
import com.smartpark.parqueo.mensualidades.Coberturas;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.postgresql.util.PSQLException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class EntradaService {

    record Actual(VistaEstancia estancia, String qr) {}

    record EnEspera(UUID idEstancia, String codigo, String placaLeida, Instant fechaHoraSolicitud) {}

    record QrEmitido(String token) {}

    private record Sesion(UUID idSesion, UUID idEstancia, String estado) {}

    private record Identificado(UUID idVehiculo, String placa) {}

    private final JdbcClient db;
    private final TransactionTemplate transaccion;
    private final EstanciasService estancias;
    private final Puestos puestos;
    private final Vehiculos vehiculos;
    private final Coberturas mensualidades;
    private final Imagenes imagenes;
    private final Auditoria auditoria;

    EntradaService(
            JdbcClient db,
            TransactionTemplate transaccion,
            EstanciasService estancias,
            Puestos puestos,
            Vehiculos vehiculos,
            Coberturas mensualidades,
            Imagenes imagenes,
            Auditoria auditoria) {
        this.db = db;
        this.transaccion = transaccion;
        this.estancias = estancias;
        this.puestos = puestos;
        this.vehiculos = vehiculos;
        this.mensualidades = mensualidades;
        this.imagenes = imagenes;
        this.auditoria = auditoria;
    }

    /** RF-01: opens a request from a plate reading at the entrance. The image can be null. */
    VistaEstancia registrarLectura(String lectura, byte[] imagen, Encargado encargado) {
        var placa = Placa.normalizar(lectura);
        var leida = Tiempo.ahora();
        try {
            return abrirSolicitud(lectura, placa, imagen, encargado);
        } catch (ErrorApi rechazo) {
            // After the rollback: the alert stays although the entrance is rejected.
            if (placa != null) alertarSiEstaDentro(placa, leida, encargado);
            throw rechazo;
        }
    }

    private VistaEstancia abrirSolicitud(String lectura, String placa, byte[] imagen, Encargado encargado) {
        var id = enTransaccion(() -> {
            var idVehiculo = placa == null ? null : vehiculoLibre(placa);
            var nueva = db.sql("""
                            INSERT INTO estancia (placa_leida, id_vehiculo, estado)
                            VALUES (:lectura, :vehiculo, :estado) RETURNING id_estancia""")
                    .param("lectura", Placa.limpiar(lectura))
                    .param("vehiculo", idVehiculo)
                    .param("estado", (placa == null ? EstadoEstancia.EN_ESPERA : EstadoEstancia.SOLICITADA).name())
                    .query(UUID.class)
                    .single();
            imagenes.guardar(nueva, Imagenes.Momento.ENTRADA, imagen);
            if (placa != null) cerrarSiEstaLleno(nueva);
            auditoria.estancia(
                    "LECTURA_PLACA_ENTRADA", nueva, Origen.SIMULADO, encargado, "Lectura: " + lectura);
            return nueva;
        });
        return estancias.ver(id);
    }

    /**
     * One plate cannot be inside twice: one of the two vehicles has a plate that is not
     * its own. Reading it again does not repeat an alert that is still open. A vehicle
     * that came in after the reading started is the same one, still at the gate.
     */
    private void alertarSiEstaDentro(String placa, Instant leida, Encargado encargado) {
        transaccion.executeWithoutResult(estado -> db.sql("""
                        SELECT e.* FROM estancia e JOIN vehiculo v USING (id_vehiculo)
                        WHERE v.placa = :placa AND e.estado IN ('ACTIVA', 'PAGADA')
                          AND e.fecha_hora_ingreso < :leida
                        FOR UPDATE OF e""")
                .param("placa", placa)
                .param("leida", Tiempo.parametro(leida))
                .query(Estancia::leer)
                .optional()
                .ifPresent(dentro -> alertarPlacaRepetida(dentro, encargado)));
    }

    /** With the stay locked: its spot does not change and no other reading adds the alert. */
    private void alertarPlacaRepetida(Estancia dentro, Encargado encargado) {
        var nuevas = db.sql("""
                        INSERT INTO incidencia (id_estancia, id_puesto, tipo, origen)
                        SELECT :id, :puesto, 'PLACA_YA_DENTRO', 'SISTEMA'
                        WHERE NOT EXISTS (SELECT 1 FROM incidencia
                                          WHERE id_estancia = :id AND tipo = 'PLACA_YA_DENTRO'
                                            AND estado <> 'RESUELTA')""")
                .param("id", dentro.idEstancia())
                .param("puesto", dentro.ultimoPuesto())
                .update();
        if (nuevas > 0) {
            auditoria.estancia(
                    "INGRESO_RECHAZADO",
                    dentro.idEstancia(),
                    Origen.SIMULADO,
                    encargado,
                    "La placa ya está dentro");
        }
    }

    /** RN-10: a vehicle that came in while the system was down. */
    VistaEstancia cargarContingencia(Peticiones.Contingencia dto, Encargado encargado) {
        var placa = Placa.normalizar(dto.placa());
        if (placa == null) throw ErrorApi.datosInvalidos("Placa inválida");
        var ingreso = dto.ingreso();
        if (ingreso.isAfter(Tiempo.ahora())) {
            throw ErrorApi.datosInvalidos("La hora anotada no puede ser futura");
        }
        var id = enTransaccion(() -> {
            var idVehiculo = vehiculoLibre(placa);
            puestos.bloquearAsignaciones();
            var puesto = puestos.porCodigo(dto.codigoPuesto());
            if (puesto.estado() != EstadoPuesto.DISPONIBLE) throw Puestos.noDisponible();
            var nueva = db.sql("""
                            INSERT INTO estancia (placa_leida, id_vehiculo, id_puesto_asignado,
                              id_puesto_ocupado, fecha_hora_ingreso, estado, ocupacion,
                              es_contingencia, es_mensual)
                            VALUES (:placa, :vehiculo, :puesto, :puesto, :ingreso, 'ACTIVA',
                              'CONFIRMADA', TRUE, :mensual)
                            RETURNING id_estancia""")
                    .param("placa", placa)
                    .param("vehiculo", idVehiculo)
                    .param("puesto", puesto.idPuesto())
                    .param("ingreso", Tiempo.parametro(ingreso))
                    .param("mensual", mensualidades.cubre(idVehiculo, ingreso))
                    .query(UUID.class)
                    .single();
            puestos.cambiarEstado(puesto.idPuesto(), EstadoPuesto.OCUPADO);
            db.sql("""
                            INSERT INTO confirmacion_ocupacion (id_estancia, id_puesto, metodo)
                            VALUES (:id, :puesto, 'MANUAL')""")
                    .param("id", nueva)
                    .param("puesto", puesto.idPuesto())
                    .update();
            auditoria.estancia(
                    "CONTINGENCIA",
                    nueva,
                    Origen.ENCARGADO,
                    encargado,
                    placa + ", puesto " + puesto.codigo() + ", ingreso " + Tiempo.texto(ingreso));
            return nueva;
        });
        return estancias.ver(id);
    }

    /** Vehicle at the entrance: the last request that has not come in yet. */
    Actual actual() {
        // The driver has to see why the request was closed (RF-06, RN-05).
        var ultima = db.sql("""
                        SELECT id_estancia FROM estancia
                        WHERE estado IN ('EN_ESPERA', 'SOLICITADA')
                           OR (estado = 'CANCELADA'
                               AND motivo_cierre IN ('PARQUEADERO_LLENO', 'RESERVA_CANCELADA')
                               AND fecha_hora_solicitud > :desde)
                        ORDER BY fecha_hora_solicitud DESC LIMIT 1""")
                .param("desde", Tiempo.parametro(Tiempo.ahora().minusSeconds(30)))
                .query(UUID.class)
                .optional();
        if (ultima.isEmpty()) return new Actual(null, null);
        var qr = db.sql("SELECT estado FROM sesion_qr WHERE id_estancia = :id")
                .param("id", ultima.get())
                .query(String.class)
                .optional();
        return new Actual(estancias.ver(ultima.get()), qr.orElse(null));
    }

    /** Requests waiting for the attendant to confirm the plate. */
    List<EnEspera> enEspera() {
        return db.sql("""
                        SELECT id_estancia, codigo, placa_leida, fecha_hora_solicitud FROM estancia
                        WHERE estado = 'EN_ESPERA' ORDER BY fecha_hora_solicitud""")
                .query((fila, n) -> new EnEspera(
                        fila.getObject("id_estancia", UUID.class),
                        fila.getString("codigo"),
                        fila.getString("placa_leida"),
                        Tiempo.leer(fila, "fecha_hora_solicitud")))
                .list();
    }

    VistaEstancia corregirPlaca(UUID id, String texto, Encargado encargado) {
        var placa = Placa.normalizar(texto);
        if (placa == null) throw ErrorApi.datosInvalidos("Placa inválida");
        return resolverEspera(
                id, encargado, "CORRECCION_PLACA", () -> new Identificado(vehiculoLibre(placa), placa));
    }

    /** Vehicle without a plate: gets an SP-number and a description. */
    VistaEstancia asignarProvisional(UUID id, String descripcion, Encargado encargado) {
        return resolverEspera(id, encargado, "PLACA_PROVISIONAL", () -> {
            var placa = vehiculos.siguientePlacaProvisional();
            return new Identificado(vehiculos.registrarProvisional(placa, descripcion), placa);
        });
    }

    /**
     * «Esta no es mi placa»: pauses the request until the attendant fixes it. The
     * attendant is null when the driver asks.
     */
    VistaEstancia rechazarPlaca(UUID id, Encargado encargado) {
        enTransaccion(() -> {
            if (!estancias.bloquear(id).esperaDestino()) {
                throw ErrorApi.conflicto("La placa ya no se puede rechazar");
            }
            db.sql("UPDATE estancia SET estado = 'EN_ESPERA', id_vehiculo = NULL WHERE id_estancia = :id")
                    .param("id", id)
                    .update();
            var origen = encargado == null ? Origen.CONDUCTOR : Origen.ENCARGADO;
            auditoria.estancia("PLACA_RECHAZADA", id, origen, encargado, null);
            return id;
        });
        return estancias.ver(id);
    }

    /** RF-03: new token for the QR. It replaces any QR not scanned yet. */
    QrEmitido emitirQr(UUID id) {
        var token = TokenQr.generar();
        enTransaccion(() -> {
            var estancia = estancias.bloquear(id);
            var abierta = db.sql("""
                            SELECT EXISTS (SELECT 1 FROM sesion_qr
                                           WHERE id_estancia = :id AND estado = 'ABIERTA')""")
                    .param("id", id)
                    .query(Boolean.class)
                    .single();
            if (estancia.estado() != EstadoEstancia.SOLICITADA || abierta) {
                throw ErrorApi.conflicto("La solicitud no admite un QR nuevo");
            }
            return db.sql("""
                            INSERT INTO sesion_qr (id_estancia, token_hash, fecha_creacion)
                            VALUES (:id, :resumen, :ahora)
                            ON CONFLICT (id_estancia) DO UPDATE
                            SET token_hash = EXCLUDED.token_hash, fecha_creacion = EXCLUDED.fecha_creacion""")
                    .param("id", id)
                    .param("resumen", TokenQr.resumen(token))
                    .param("ahora", Tiempo.parametro(Tiempo.ahora()))
                    .update();
        });
        return new QrEmitido(token);
    }

    /** The driver scanned the QR: the temporary session starts. The token can be null. */
    VistaEstancia abrirSesion(String token) {
        if (token == null) throw accesoNoValido();
        var sesion = db.sql("""
                        SELECT id_sesion, id_estancia, estado FROM sesion_qr
                        WHERE token_hash = CAST(:resumen AS bpchar)""")
                .param("resumen", TokenQr.resumen(token))
                .query(Sesion.class)
                .optional()
                .orElseThrow(EntradaService::accesoNoValido);
        // The condition keeps a session revoked meanwhile from opening again.
        var abierta = db.sql("""
                        UPDATE sesion_qr SET estado = 'ABIERTA'
                        WHERE id_sesion = :id AND estado IN ('EMITIDA', 'ABIERTA')""")
                .param("id", sesion.idSesion())
                .update();
        if (abierta == 0) throw accesoNoValido();
        return estancias.ver(sesion.idEstancia());
    }

    private static ErrorApi accesoNoValido() {
        return ErrorApi.noAutorizado("Acceso no válido");
    }

    private VistaEstancia resolverEspera(
            UUID id, Encargado encargado, String accion, Supplier<Identificado> identificar) {
        enTransaccion(() -> {
            var estancia = estancias.bloquear(id);
            if (estancia.estado() != EstadoEstancia.EN_ESPERA) {
                throw ErrorApi.conflicto("La solicitud no espera una corrección");
            }
            var identificado = identificar.get();
            db.sql("UPDATE estancia SET id_vehiculo = :vehiculo, estado = 'SOLICITADA' WHERE id_estancia = :id")
                    .param("vehiculo", identificado.idVehiculo())
                    .param("id", id)
                    .update();
            cerrarSiEstaLleno(id);
            auditoria.estancia(
                    accion,
                    id,
                    Origen.ENCARGADO,
                    encargado,
                    estancia.placaLeida() + " -> " + identificado.placa());
            return id;
        });
        return estancias.ver(id);
    }

    /**
     * Finds or registers the vehicle. A previous request that never got a spot is
     * replaced; any other open stay blocks the plate.
     */
    private UUID vehiculoLibre(String placa) {
        var idVehiculo = vehiculos.registrar(placa);
        db.sql("""
                        SELECT * FROM estancia
                        WHERE id_vehiculo = :vehiculo AND estado = 'SOLICITADA' AND id_puesto_asignado IS NULL
                        FOR UPDATE""")
                .param("vehiculo", idVehiculo)
                .query(Estancia::leer)
                .optional()
                .ifPresent(previa -> estancias.cancelar(previa, MotivoCierre.REEMPLAZADA));
        return idVehiculo;
    }

    private void cerrarSiEstaLleno(UUID id) {
        if (puestos.hayDisponibles()) return;
        estancias.cancelar(estancias.bloquear(id), MotivoCierre.PARQUEADERO_LLENO);
    }

    /** The unique index is the final word on one open stay per vehicle. */
    private <T> T enTransaccion(Supplier<T> accion) {
        try {
            return transaccion.execute(estado -> accion.get());
        } catch (DuplicateKeyException error) {
            if (error.getRootCause() instanceof PSQLException causa
                    && causa.getServerErrorMessage() != null
                    && "uq_estancia_abierta_vehiculo".equals(causa.getServerErrorMessage().getConstraint())) {
                throw ErrorApi.conflicto("La placa ya tiene una estancia en curso");
            }
            throw error;
        }
    }
}
