package com.smartpark.parqueo.acceso;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.regex.Pattern;

public final class TokenQr {

    private static final SecureRandom AZAR = new SecureRandom();
    private static final Pattern CABECERA = Pattern.compile("Bearer (\\S+)");

    private TokenQr() {}

    /** 256 random bits: the QR reveals nothing about the plate or the stay. */
    public static String generar() {
        var bytes = new byte[32];
        AZAR.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String resumen(String token) {
        try {
            var sha256 = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(sha256.digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException(error);
        }
    }

    /** Token of the Authorization header, or null. */
    public static String deCabecera(String authorization) {
        if (authorization == null) return null;
        var partes = CABECERA.matcher(authorization);
        return partes.matches() ? partes.group(1) : null;
    }
}
