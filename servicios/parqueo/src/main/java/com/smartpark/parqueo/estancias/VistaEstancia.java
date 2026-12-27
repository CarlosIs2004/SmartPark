package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.comun.Tiempo;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.UUID;

/** A stay as the driver and the attendant see it. */
record VistaEstancia(
        UUID idEstancia,
        String codigo,
        String estado,
        String ocupacion,
        boolean esMensual,
        boolean esContingencia,
        String motivoCierre,
        String placa,
        String placaLeida,
        String destino,
        PuestoActual puesto,
        Instant fechaHoraSolicitud,
        Instant fechaLimiteConfirmacion,
        Instant fechaHoraIngreso,
        Instant fechaLimiteSalida,
        Instant fechaHoraSalida) {

    record PuestoActual(String codigo, BigDecimal coordX, BigDecimal coordY, String estado) {}

    /** The spot is only the one the stay holds: see Estancia.puestoRetenido. */
    static final String CONSULTA = """
            SELECT e.*, v.placa, z.nombre AS destino, p.codigo AS puesto_codigo,
                   p.coord_x, p.coord_y, p.estado AS puesto_estado
            FROM estancia e
            LEFT JOIN vehiculo v USING (id_vehiculo)
            LEFT JOIN zona z ON z.id_zona = e.id_zona_destino
            LEFT JOIN puesto p ON p.id_puesto = COALESCE(e.id_puesto_ocupado, e.id_puesto_asignado)
              AND e.ocupacion <> 'NO_CONFIRMADA' AND e.estado <> 'CERRADA'
            WHERE e.id_estancia = :id""";

    static VistaEstancia leer(ResultSet fila, int n) throws SQLException {
        var codigoPuesto = fila.getString("puesto_codigo");
        return new VistaEstancia(
                fila.getObject("id_estancia", UUID.class),
                fila.getString("codigo"),
                fila.getString("estado"),
                fila.getString("ocupacion"),
                fila.getBoolean("es_mensual"),
                fila.getBoolean("es_contingencia"),
                fila.getString("motivo_cierre"),
                fila.getString("placa"),
                fila.getString("placa_leida"),
                fila.getString("destino"),
                codigoPuesto == null
                        ? null
                        : new PuestoActual(
                                codigoPuesto,
                                fila.getBigDecimal("coord_x"),
                                fila.getBigDecimal("coord_y"),
                                fila.getString("puesto_estado")),
                Tiempo.leer(fila, "fecha_hora_solicitud"),
                Tiempo.leer(fila, "fecha_limite_confirmacion"),
                Tiempo.leer(fila, "fecha_hora_ingreso"),
                Tiempo.leer(fila, "fecha_limite_salida"),
                Tiempo.leer(fila, "fecha_hora_salida"));
    }
}
