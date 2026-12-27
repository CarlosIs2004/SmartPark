package com.smartpark.parqueo.comun;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

/** No route needs more than a few hundred bytes. Tomcat does not limit JSON bodies. */
@Component
class LimiteDeCuerpo extends OncePerRequestFilter {

    private static final long BYTES_MAXIMO = 100 * 1024;

    private final JsonMapper json;

    LimiteDeCuerpo(JsonMapper json) {
        this.json = json;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest peticion, HttpServletResponse respuesta, FilterChain cadena)
            throws ServletException, IOException {
        if (peticion.getContentLengthLong() > BYTES_MAXIMO) {
            rechazar(respuesta, HttpStatus.valueOf(413), "request entity too large");
        } else if (peticion.getHeader(HttpHeaders.TRANSFER_ENCODING) != null) {
            // Sent in pieces, its size is unknown until it has been read.
            rechazar(respuesta, HttpStatus.LENGTH_REQUIRED, "Falta el tamaño del cuerpo");
        } else {
            cadena.doFilter(peticion, respuesta);
        }
    }

    private void rechazar(HttpServletResponse respuesta, HttpStatus estado, String mensaje) throws IOException {
        respuesta.setStatus(estado.value());
        respuesta.setContentType(MediaType.APPLICATION_JSON_VALUE);
        respuesta.getOutputStream().write(json.writeValueAsBytes(ErrorApi.cuerpo(estado, mensaje)));
    }
}
