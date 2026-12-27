package com.smartpark.parqueo.estancias;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;

/** RF-09: started fractions between the entry and the cut, times the rate. */
record Cobro(long minutos, long fracciones, BigDecimal total) {

    static Cobro calcular(Instant entrada, Instant corte, int minutosFraccion, BigDecimal valorFraccion) {
        var milisegundos = Duration.between(entrada, corte).toMillis();
        var fracciones = Math.max(1, Math.ceilDiv(milisegundos, minutosFraccion * 60_000L));
        return new Cobro(
                Math.floorDiv(milisegundos, 60_000L),
                fracciones,
                valorFraccion.multiply(BigDecimal.valueOf(fracciones)));
    }
}
