package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.mapa.Puesto;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;

/**
 * Last known location of a driver. Overwritten by each reading: the driver's route is
 * never stored (RNF-10).
 */
record Ubicacion(
        // Point the driver has stayed around, and since when.
        BigDecimal referenciaX,
        BigDecimal referenciaY,
        Instant estableDesde,
        BigDecimal ultimaX,
        BigDecimal ultimaY,
        BigDecimal precisionM,
        Instant ultimaLectura) {

    // RF-16. The radius is configured per spot; these two are fixed by the requirement.
    static final int SEGUNDOS_QUIETO = 60;
    private static final double METROS_QUIETO = 5;
    // RN-12 asks to tolerate an intermittent signal. A longer gap proves nothing
    // about where the driver was, so the minute starts again.
    private static final double SEGUNDOS_SIN_SENAL = 20;

    record Lectura(BigDecimal x, BigDecimal y, BigDecimal precisionM) {}

    enum Motivo {
        SIN_UBICACION("No hay una ubicación reciente"),
        PRECISION_INSUFICIENTE("La ubicación no es lo bastante precisa"),
        FUERA_DEL_RADIO("La ubicación no corresponde al puesto"),
        EN_MOVIMIENTO("El vehículo debe estar quieto un minuto");

        final String mensaje;

        Motivo(String mensaje) {
            this.mensaje = mensaje;
        }
    }

    /** Conditions 1 and 2 of RF-16 for one spot. The reason is null when both hold. */
    record Evaluacion(Motivo motivo, BigDecimal distanciaM, long segundosQuieto) {}

    /** Next stored location after a reading: keeps the minute or restarts it. */
    static Ubicacion siguiente(Ubicacion previa, Lectura lectura, Instant ahora) {
        var sigueQuieto = previa != null
                && segundos(previa.ultimaLectura, ahora) <= SEGUNDOS_SIN_SENAL
                && distancia(lectura.x, lectura.y, previa.referenciaX, previa.referenciaY) <= METROS_QUIETO;
        return new Ubicacion(
                sigueQuieto ? previa.referenciaX : lectura.x,
                sigueQuieto ? previa.referenciaY : lectura.y,
                sigueQuieto ? previa.estableDesde : ahora,
                lectura.x,
                lectura.y,
                lectura.precisionM,
                ahora);
    }

    /** The location is null when the driver has sent none. */
    static Evaluacion evaluar(Ubicacion ubicacion, Puesto puesto, Instant ahora) {
        if (ubicacion == null || segundos(ubicacion.ultimaLectura, ahora) > SEGUNDOS_SIN_SENAL) {
            return new Evaluacion(Motivo.SIN_UBICACION, null, 0);
        }
        var radio = puesto.radioValidacionM();
        var distancia = distancia(ubicacion.ultimaX, ubicacion.ultimaY, puesto.coordX(), puesto.coordY());
        var quieto = segundos(ubicacion.estableDesde, ahora);
        Motivo motivo = null;
        if (ubicacion.precisionM.doubleValue() > radio) {
            motivo = Motivo.PRECISION_INSUFICIENTE;
        } else if (distancia > radio) {
            motivo = Motivo.FUERA_DEL_RADIO;
        } else if (quieto < SEGUNDOS_QUIETO) {
            motivo = Motivo.EN_MOVIMIENTO;
        }
        return new Evaluacion(
                motivo, BigDecimal.valueOf(Math.round(distancia * 100), 2), (long) Math.floor(quieto));
    }

    private static double distancia(BigDecimal x1, BigDecimal y1, BigDecimal x2, BigDecimal y2) {
        return Math.hypot(x1.doubleValue() - x2.doubleValue(), y1.doubleValue() - y2.doubleValue());
    }

    private static double segundos(Instant desde, Instant hasta) {
        return Duration.between(desde, hasta).toMillis() / 1000.0;
    }
}
