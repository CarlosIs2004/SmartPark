package com.smartpark.parqueo.estancias;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class FechaIsoTest {

    @ParameterizedTest
    @CsvSource({
        "2026-12-14T08:30:00.123Z, 2026-12-14T08:30:00.123Z",
        "2026-12-14T08:30:00-05:00, 2026-12-14T13:30:00Z",
        "2026-12-14, 2026-12-14T00:00:00Z",
    })
    void leeFechasIso(String texto, Instant esperada) {
        assertThat(FechaIso.leer(texto)).isEqualTo(esperada);
    }

    @Test
    void sinZonaUsaLaDelServidor() {
        var local = LocalDateTime.of(2026, 12, 14, 8, 30);
        assertThat(FechaIso.leer("2026-12-14T08:30")).isEqualTo(local.atZone(ZoneId.systemDefault()).toInstant());
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "08:30", "2026-02-30T08:00:00Z", "ayer"})
    void rechazaLoDemas(String texto) {
        assertThat(FechaIso.leer(texto)).isNull();
    }
}
