package com.smartpark.parqueo.comun;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;

/** Error with the body the web expects: a code to choose a screen, or only a text. */
public class ErrorApi extends RuntimeException {

    private final HttpStatus estado;
    private final String codigo;

    private ErrorApi(HttpStatus estado, String codigo, String mensaje) {
        super(mensaje);
        this.estado = estado;
        this.codigo = codigo;
    }

    public static ErrorApi datosInvalidos(String mensaje) {
        return new ErrorApi(HttpStatus.BAD_REQUEST, null, mensaje);
    }

    public static ErrorApi noAutorizado(String mensaje) {
        return new ErrorApi(HttpStatus.UNAUTHORIZED, null, mensaje);
    }

    public static ErrorApi noAutorizado(String codigo, String mensaje) {
        return new ErrorApi(HttpStatus.UNAUTHORIZED, codigo, mensaje);
    }

    public static ErrorApi prohibido(String mensaje) {
        return new ErrorApi(HttpStatus.FORBIDDEN, null, mensaje);
    }

    public static ErrorApi noEncontrado(String mensaje) {
        return new ErrorApi(HttpStatus.NOT_FOUND, null, mensaje);
    }

    public static ErrorApi conflicto(String mensaje) {
        return new ErrorApi(HttpStatus.CONFLICT, null, mensaje);
    }

    public static ErrorApi conflicto(String codigo, String mensaje) {
        return new ErrorApi(HttpStatus.CONFLICT, codigo, mensaje);
    }

    public static ErrorApi noDisponible(String mensaje) {
        return new ErrorApi(HttpStatus.SERVICE_UNAVAILABLE, null, mensaje);
    }

    public HttpStatus estado() {
        return estado;
    }

    Map<String, Object> cuerpo() {
        if (codigo == null) return cuerpo(estado, getMessage());
        var cuerpo = new LinkedHashMap<String, Object>();
        cuerpo.put("codigo", codigo);
        cuerpo.put("message", getMessage());
        return cuerpo;
    }

    /** Same shape as the errors of Identidad. */
    static Map<String, Object> cuerpo(HttpStatus estado, Object mensaje) {
        var cuerpo = new LinkedHashMap<String, Object>();
        cuerpo.put("message", mensaje);
        cuerpo.put("error", estado.getReasonPhrase());
        cuerpo.put("statusCode", estado.value());
        return cuerpo;
    }
}
