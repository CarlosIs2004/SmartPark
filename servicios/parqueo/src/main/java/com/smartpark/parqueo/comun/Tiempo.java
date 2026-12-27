package com.smartpark.parqueo.comun;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;

/** Instants with milliseconds, the precision of the API. */
public final class Tiempo {

    private static final DateTimeFormatter ISO =
            DateTimeFormatter.ofPattern("uuuu-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC);

    private Tiempo() {}

    public static Instant ahora() {
        return Instant.now().truncatedTo(ChronoUnit.MILLIS);
    }

    /** UTC with milliseconds, also when they are zero: Instant.toString drops them. */
    public static String texto(Instant instante) {
        return ISO.format(instante);
    }

    /** The PostgreSQL driver takes and returns TIMESTAMPTZ as OffsetDateTime. */
    public static OffsetDateTime parametro(Instant instante) {
        return instante == null ? null : instante.atOffset(ZoneOffset.UTC);
    }

    public static Instant leer(ResultSet fila, String columna) throws SQLException {
        var valor = fila.getObject(columna, OffsetDateTime.class);
        return valor == null ? null : valor.toInstant().truncatedTo(ChronoUnit.MILLIS);
    }
}
