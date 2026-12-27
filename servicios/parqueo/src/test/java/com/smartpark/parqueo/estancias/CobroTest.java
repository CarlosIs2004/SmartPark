package com.smartpark.parqueo.estancias;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.Instant;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class CobroTest {

    /** S01 (RF-09). */
    @ParameterizedTest(name = "de {0} a {1}: {2} fracciones, USD {3}")
    @CsvSource({
        "08:00:00, 09:10:00, 2, 2.00, 70",
        "08:00:00, 09:00:00, 1, 1.00, 60",
        "08:00:00, 09:00:01, 2, 2.00, 60",
        "08:00:00, 08:00:00, 1, 1.00, 0",
    })
    void cobraLasFraccionesIniciadas(String desde, String hasta, long fracciones, BigDecimal total, long minutos) {
        var cobro = Cobro.calcular(hora(desde), hora(hasta), 60, new BigDecimal("1.00"));

        assertThat(cobro).isEqualTo(new Cobro(minutos, fracciones, total));
    }

    private static Instant hora(String hora) {
        return Instant.parse("2026-12-14T" + hora + "Z");
    }
}
