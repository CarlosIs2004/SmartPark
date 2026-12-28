package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.comun.Tiempo;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.UUID;

/** Row of a stay, as the operations need it. */
public record Estancia(
        UUID idEstancia,
        UUID idVehiculo,
        String placaLeida,
        UUID idZonaDestino,
        UUID idPuestoAsignado,
        UUID idPuestoOcupado,
        Instant fechaLimiteConfirmacion,
        Instant fechaHoraIngreso,
        // Time the fee is calculated to, while the attendant collects it.
        Instant fechaHoraCorte,
        // End of the grace period after the last payment (RN-08).
        Instant fechaLimiteSalida,
        // It came in with a monthly pass in force (RF-22).
        boolean esMensual,
        EstadoEstancia estado,
        EstadoOcupacion ocupacion) {

    static Estancia leer(ResultSet fila, int n) throws SQLException {
        return new Estancia(
                fila.getObject("id_estancia", UUID.class),
                fila.getObject("id_vehiculo", UUID.class),
                fila.getString("placa_leida"),
                fila.getObject("id_zona_destino", UUID.class),
                fila.getObject("id_puesto_asignado", UUID.class),
                fila.getObject("id_puesto_ocupado", UUID.class),
                Tiempo.leer(fila, "fecha_limite_confirmacion"),
                Tiempo.leer(fila, "fecha_hora_ingreso"),
                Tiempo.leer(fila, "fecha_hora_corte"),
                Tiempo.leer(fila, "fecha_limite_salida"),
                fila.getBoolean("es_mensual"),
                EstadoEstancia.valueOf(fila.getString("estado")),
                EstadoOcupacion.valueOf(fila.getString("ocupacion")));
    }

    boolean estaDentro() {
        return estado == EstadoEstancia.ACTIVA || estado == EstadoEstancia.PAGADA;
    }

    /** Requested, and the driver has not chosen a destination yet. */
    boolean esperaDestino() {
        return estado == EstadoEstancia.SOLICITADA && idPuestoAsignado == null;
    }

    UUID ultimoPuesto() {
        return idPuestoOcupado != null ? idPuestoOcupado : idPuestoAsignado;
    }

    /** Spot the stay holds now: none if it was never confirmed or it is closed. */
    UUID puestoRetenido() {
        return ocupacion == EstadoOcupacion.NO_CONFIRMADA || estado == EstadoEstancia.CERRADA
                ? null
                : ultimoPuesto();
    }
}
