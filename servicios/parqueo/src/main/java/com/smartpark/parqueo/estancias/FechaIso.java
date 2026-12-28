package com.smartpark.parqueo.estancias;

import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;

final class FechaIso {

    private FechaIso() {}

    /**
     * Reads an ISO 8601 date. Without a time it is midnight UTC; without a zone, the time
     * of the server. Returns null when the text is not a date.
     */
    static Instant leer(String texto) {
        try {
            var fecha = DateTimeFormatter.ISO_DATE_TIME.parseBest(
                    texto.length() == 10 ? texto + "T00:00Z" : texto, OffsetDateTime::from, LocalDateTime::from);
            var instante = fecha instanceof OffsetDateTime conZona
                    ? conZona.toInstant()
                    : ((LocalDateTime) fecha).atZone(ZoneId.systemDefault()).toInstant();
            return instante.truncatedTo(ChronoUnit.MILLIS);
        } catch (DateTimeException error) {
            return null;
        }
    }
}
