package com.smartpark.parqueo.estancias;

import java.util.Locale;
import java.util.regex.Pattern;

public final class Placa {

    private static final Pattern FORMATO = Pattern.compile("([A-Z]{3})[- ]?([0-9]{3,4})");

    // Non-breaking spaces too, which String.strip leaves.
    private static final Pattern BORDES = Pattern.compile("^[\\s\\p{Z}\\uFEFF]+|[\\s\\p{Z}\\uFEFF]+$");

    private Placa() {}

    /** Returns the plate as ABC-1234, or null when the text is not a plate. */
    public static String normalizar(String texto) {
        var partes = FORMATO.matcher(limpiar(texto));
        return partes.matches() ? partes.group(1) + "-" + partes.group(2) : null;
    }

    /** The reading as it is stored, plate or not. */
    static String limpiar(String texto) {
        return BORDES.matcher(texto).replaceAll("").toUpperCase(Locale.ROOT);
    }
}
