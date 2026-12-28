package com.smartpark.parqueo.comun;

import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import tools.jackson.core.JacksonException;

@RestControllerAdvice
class ManejadorDeErrores {

    private static final Logger REGISTRO = LoggerFactory.getLogger(ManejadorDeErrores.class);

    @ExceptionHandler
    ResponseEntity<Map<String, Object>> propio(ErrorApi error) {
        return ResponseEntity.status(error.estado()).body(error.cuerpo());
    }

    @ExceptionHandler
    ResponseEntity<Map<String, Object>> camposInvalidos(MethodArgumentNotValidException error) {
        var mensajes = error.getFieldErrors().stream()
                .map(campo -> nombreEnJson(campo.getField()) + ": " + campo.getDefaultMessage())
                .sorted()
                .toList();
        return responder(HttpStatus.BAD_REQUEST, mensajes);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, HttpMediaTypeNotSupportedException.class})
    ResponseEntity<Map<String, Object>> cuerpoIlegible(Exception error) {
        if (error.getCause() instanceof JacksonException causa && !causa.getPath().isEmpty()) {
            var campo = causa.getPath().getFirst().getPropertyName();
            return responder(HttpStatus.BAD_REQUEST, List.of(campo + ": el tipo de dato no es válido"));
        }
        return responder(HttpStatus.BAD_REQUEST, "El cuerpo de la petición no es válido");
    }

    @ExceptionHandler
    ResponseEntity<Map<String, Object>> idInvalido(MethodArgumentTypeMismatchException error) {
        return responder(HttpStatus.BAD_REQUEST, "Validation failed (uuid is expected)");
    }

    @ExceptionHandler({
        NoHandlerFoundException.class,
        NoResourceFoundException.class,
        HttpRequestMethodNotSupportedException.class
    })
    ResponseEntity<Map<String, Object>> rutaInexistente(HttpServletRequest peticion) {
        return responder(
                HttpStatus.NOT_FOUND, "Cannot " + peticion.getMethod() + " " + peticion.getRequestURI());
    }

    @ExceptionHandler
    ResponseEntity<Map<String, Object>> inesperado(Exception error) {
        REGISTRO.error("Error inesperado", error);
        return ResponseEntity.internalServerError()
                .body(Map.of("statusCode", 500, "message", "Internal server error"));
    }

    private static String nombreEnJson(String campo) {
        return campo.replaceAll("([A-Z])", "_$1").toLowerCase(Locale.ROOT);
    }

    private static ResponseEntity<Map<String, Object>> responder(HttpStatus estado, Object mensaje) {
        return ResponseEntity.status(estado).body(ErrorApi.cuerpo(estado, mensaje));
    }
}
