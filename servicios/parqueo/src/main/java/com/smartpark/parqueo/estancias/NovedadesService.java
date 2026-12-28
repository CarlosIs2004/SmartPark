package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.auditoria.Auditoria;
import com.smartpark.parqueo.auditoria.Auditoria.Origen;
import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.mapa.EstadoPuesto;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** Reports of the driver and alerts of the system, for the attendant (RF-23). */
@Service
class NovedadesService {

    record Novedad(
            UUID idIncidencia,
            String origen,
            String tipo,
            String estado,
            UUID idEstancia,
            String codigoEstancia,
            String placa,
            String puesto,
            String observacion,
            String solucion,
            Instant fechaReporte,
            Instant fechaResolucion) {}

    record Reportada(Novedad novedad, VistaEstancia estancia) {}

    private record Incidencia(UUID idIncidencia, UUID idEstancia, UUID idPuesto, String tipo, String estado) {}

    private static final String PUESTO_OCUPADO = "PUESTO_OCUPADO";
    private static final String UBICACION_NO_VALIDADA = "UBICACION_NO_VALIDADA";

    /**
     * The spot of a report is the one it is about. A repeated plate is about the vehicle:
     * its spot is the one the stay holds now, if any (see Estancia.puestoRetenido).
     */
    private static final String CONSULTA = """
            SELECT i.*, e.codigo AS codigo_estancia, v.placa, p.codigo AS puesto
            FROM incidencia i
            JOIN estancia e USING (id_estancia)
            LEFT JOIN puesto p ON p.id_puesto = CASE
              WHEN i.tipo <> 'PLACA_YA_DENTRO' THEN i.id_puesto
              WHEN e.ocupacion <> 'NO_CONFIRMADA' AND e.estado <> 'CERRADA'
                THEN COALESCE(e.id_puesto_ocupado, e.id_puesto_asignado)
              END
            LEFT JOIN vehiculo v USING (id_vehiculo)
            """;

    private final JdbcClient db;
    private final TransactionTemplate transaccion;
    private final EstanciasService estancias;
    private final ReservasService reservas;
    private final Puestos puestos;
    private final Auditoria auditoria;

    NovedadesService(
            JdbcClient db,
            TransactionTemplate transaccion,
            EstanciasService estancias,
            ReservasService reservas,
            Puestos puestos,
            Auditoria auditoria) {
        this.db = db;
        this.transaccion = transaccion;
        this.estancias = estancias;
        this.reservas = reservas;
        this.puestos = puestos;
        this.auditoria = auditoria;
    }

    Reportada reportar(UUID id, Peticiones.Novedad dto) {
        UUID idIncidencia = transaccion.execute(estado -> {
            var estancia = estancias.bloquearDentro(id);
            var puesto = puestos.porId(estancia.ultimoPuesto());
            var visto = dto.codigoPuesto();
            if (visto != null && !visto.isEmpty() && !visto.equals(puesto.codigo())) {
                throw ErrorApi.conflicto("PUESTO_CAMBIADO", "Ese ya no es su puesto");
            }
            var nueva = db.sql("""
                            INSERT INTO incidencia (id_estancia, id_puesto, origen, tipo, observacion)
                            VALUES (:id, :puesto, 'CONDUCTOR', :tipo, :observacion)
                            RETURNING id_incidencia""")
                    .param("id", id)
                    .param("puesto", puesto.idPuesto())
                    .param("tipo", dto.tipo())
                    .param("observacion", dto.observacion())
                    .query(UUID.class)
                    .single();
            // Once the spot is settled, a report is only information to review.
            if (estancia.ocupacion() == EstadoOcupacion.PENDIENTE) {
                if (dto.tipo().equals(PUESTO_OCUPADO)) cambiarPuesto(estancia);
                // RN-04, RN-12: without a time limit, the timer never frees the spot.
                if (dto.tipo().equals(UBICACION_NO_VALIDADA)) {
                    db.sql("UPDATE estancia SET fecha_limite_confirmacion = NULL WHERE id_estancia = :id")
                            .param("id", id)
                            .update();
                }
            }
            auditoria.estancia("NOVEDAD_REPORTADA", id, Origen.CONDUCTOR, null, dto.tipo());
            return nueva;
        });
        return new Reportada(ver(idIncidencia), estancias.ver(id));
    }

    List<Novedad> deEstancia(UUID idEstancia) {
        return db.sql(CONSULTA + """
                        WHERE i.id_estancia = :id AND i.origen = 'CONDUCTOR'
                        ORDER BY i.fecha_reporte""")
                .param("id", idEstancia)
                .query(NovedadesService::leer)
                .list();
    }

    List<Novedad> abiertas() {
        return db.sql(CONSULTA + "WHERE i.estado <> 'RESUELTA' ORDER BY i.fecha_reporte")
                .query(NovedadesService::leer)
                .list();
    }

    Novedad revisar(UUID id, Encargado encargado) {
        transaccion.executeWithoutResult(estado -> {
            if (!bloquear(id).estado().equals("PENDIENTE")) throw yaCambio();
            db.sql("UPDATE incidencia SET estado = 'EN_REVISION' WHERE id_incidencia = :id")
                    .param("id", id)
                    .update();
            auditoria.registrar("INCIDENCIA_EN_REVISION", "INCIDENCIA", id, Origen.ENCARGADO, encargado, null);
        });
        return ver(id);
    }

    Novedad resolver(UUID id, String solucion, Encargado encargado) {
        transaccion.executeWithoutResult(estado -> {
            var incidencia = bloquear(id);
            if (incidencia.estado().equals("RESUELTA")) throw yaCambio();
            db.sql("""
                            UPDATE incidencia
                            SET estado = 'RESUELTA', solucion = :solucion, fecha_resolucion = :ahora
                            WHERE id_incidencia = :id""")
                    .param("solucion", solucion)
                    .param("ahora", Tiempo.parametro(Tiempo.ahora()))
                    .param("id", id)
                    .update();
            if (incidencia.tipo().equals(PUESTO_OCUPADO)) liberarSinDueno(incidencia.idPuesto());
            if (incidencia.tipo().equals(UBICACION_NO_VALIDADA)) reanudarReserva(incidencia.idEstancia());
            auditoria.registrar(
                    "INCIDENCIA_RESUELTA", "INCIDENCIA", id, Origen.ENCARGADO, encargado, solucion);
        });
        return ver(id);
    }

    /**
     * RN-03: another vehicle is in the assigned spot. The driver gets the next nearest
     * one with a new time limit, and nobody else is sent to the old one.
     */
    private void cambiarPuesto(Estancia estancia) {
        var id = estancia.idEstancia();
        var idPuesto = reservas.reservarCercano(estancia.idZonaDestino());
        puestos.cambiarEstado(estancia.idPuestoAsignado(), EstadoPuesto.OCUPADO);
        estancias.borrarUbicacion(id);
        if (idPuesto.isEmpty()) {
            // No spot left: the attendant decides.
            db.sql("UPDATE estancia SET ocupacion = 'NO_CONFIRMADA' WHERE id_estancia = :id")
                    .param("id", id)
                    .update();
            return;
        }
        db.sql("""
                        UPDATE estancia SET id_puesto_asignado = :puesto, fecha_limite_confirmacion = :limite
                        WHERE id_estancia = :id""")
                .param("puesto", idPuesto.get())
                .param("limite", Tiempo.parametro(reservas.limiteReserva()))
                .param("id", id)
                .update();
    }

    /** The other vehicle left, or the attendant registered it somewhere else. */
    private void liberarSinDueno(UUID idPuesto) {
        puestos.bloquearAsignaciones();
        if (!puestos.tieneDueno(idPuesto)) puestos.cambiarEstado(idPuesto, EstadoPuesto.DISPONIBLE);
    }

    /** Reviewed but not confirmed: the driver gets the reservation time again. */
    private void reanudarReserva(UUID idEstancia) {
        db.sql("""
                        UPDATE estancia SET fecha_limite_confirmacion = :limite
                        WHERE id_estancia = :id AND ocupacion = 'PENDIENTE' AND estado IN ('ACTIVA', 'PAGADA')
                          AND NOT EXISTS (SELECT 1 FROM incidencia i
                                          WHERE i.id_estancia = :id AND i.tipo = 'UBICACION_NO_VALIDADA'
                                            AND i.estado <> 'RESUELTA')""")
                .param("limite", Tiempo.parametro(reservas.limiteReserva()))
                .param("id", idEstancia)
                .update();
    }

    /** Same order as every other operation: first the stay, then its records. */
    private Incidencia bloquear(UUID id) {
        estancias.bloquear(buscar(id).idEstancia());
        return buscar(id);
    }

    private Incidencia buscar(UUID id) {
        return db.sql("""
                        SELECT id_incidencia, id_estancia, id_puesto, tipo, estado
                        FROM incidencia WHERE id_incidencia = :id""")
                .param("id", id)
                .query(Incidencia.class)
                .optional()
                .orElseThrow(() -> ErrorApi.noEncontrado("Incidencia no encontrada"));
    }

    private static ErrorApi yaCambio() {
        return ErrorApi.conflicto("La incidencia ya cambió de estado");
    }

    private Novedad ver(UUID id) {
        return db.sql(CONSULTA + "WHERE i.id_incidencia = :id")
                .param("id", id)
                .query(NovedadesService::leer)
                .single();
    }

    private static Novedad leer(ResultSet fila, int n) throws SQLException {
        return new Novedad(
                fila.getObject("id_incidencia", UUID.class),
                fila.getString("origen"),
                fila.getString("tipo"),
                fila.getString("estado"),
                fila.getObject("id_estancia", UUID.class),
                fila.getString("codigo_estancia"),
                fila.getString("placa"),
                fila.getString("puesto"),
                fila.getString("observacion"),
                fila.getString("solucion"),
                Tiempo.leer(fila, "fecha_reporte"),
                Tiempo.leer(fila, "fecha_resolucion"));
    }
}
