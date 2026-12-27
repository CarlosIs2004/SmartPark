package com.smartpark.parqueo.acceso;

import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.estancias.MotivoCierre;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

/** Runs before the body is read, for every route marked with who can use it. */
@Component
public class ControlDeAcceso implements HandlerInterceptor {

    /** Request attributes the controllers receive. */
    public static final String ENCARGADO = "encargado";

    public static final String ID_ESTANCIA = "idEstancia";

    private record Sesion(UUID idEstancia, String estado, String motivoCierre) {}

    private final Identidad identidad;
    private final JdbcClient db;
    private final String rolEncargado;

    ControlDeAcceso(Identidad identidad, JdbcClient db, @Value("${parqueo.rol-encargado}") String rolEncargado) {
        this.identidad = identidad;
        this.db = db;
        this.rolEncargado = rolEncargado;
    }

    @Override
    public boolean preHandle(HttpServletRequest peticion, HttpServletResponse respuesta, Object destino) {
        if (!(destino instanceof HandlerMethod ruta)) return true;
        var authorization = peticion.getHeader(HttpHeaders.AUTHORIZATION);
        if (ruta.getBeanType().isAnnotationPresent(SoloEncargado.class)) {
            peticion.setAttribute(ENCARGADO, encargado(authorization));
        }
        if (ruta.hasMethodAnnotation(SoloConductor.class)) {
            peticion.setAttribute(ID_ESTANCIA, estanciaDelConductor(authorization));
        }
        return true;
    }

    /**
     * Asks Identidad who the caller is on every request, so revoking an account or a
     * role takes effect at once and this service never needs the JWT secret.
     */
    private Encargado encargado(String authorization) {
        var perfil = identidad.perfil(authorization);
        if (perfil.roles() == null || !perfil.roles().contains(rolEncargado)) {
            throw ErrorApi.prohibido("Permiso insuficiente");
        }
        return perfil;
    }

    /**
     * Binds the request to the stay of its QR session (RNF-04). Routes never take a
     * stay id from the driver, so one token cannot reach another vehicle's data.
     */
    private UUID estanciaDelConductor(String authorization) {
        var token = TokenQr.deCabecera(authorization);
        if (token == null) throw ErrorApi.noAutorizado("Acceso no válido");
        var sesion = db.sql("""
                        SELECT s.id_estancia, s.estado, e.motivo_cierre
                        FROM sesion_qr s JOIN estancia e USING (id_estancia)
                        WHERE s.token_hash = CAST(:resumen AS bpchar)""")
                .param("resumen", TokenQr.resumen(token))
                .query(Sesion.class)
                .optional()
                .orElseThrow(() -> ErrorApi.noAutorizado("Acceso no válido"));
        if (sesion.estado().equals("ABIERTA")) return sesion.idEstancia();
        // Tells the driver why the access ended, without any data of the stay.
        if (sesion.estado().equals("REVOCADA") && sesion.motivoCierre() != null) {
            var motivo = MotivoCierre.valueOf(sesion.motivoCierre());
            throw ErrorApi.noAutorizado(motivo.name(), motivo.mensaje());
        }
        throw ErrorApi.noAutorizado("Acceso no válido");
    }
}
