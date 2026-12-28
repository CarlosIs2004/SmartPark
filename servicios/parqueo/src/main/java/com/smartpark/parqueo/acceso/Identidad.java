package com.smartpark.parqueo.acceso;

import com.smartpark.parqueo.comun.ClienteHttp;
import com.smartpark.parqueo.comun.ErrorApi;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletionException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/** Reads from Identidad on behalf of the caller, with the caller's own token. */
@Component
public class Identidad {

    public record Cuenta(UUID idUsuario, String username, Boolean correoVerificado) {}

    private final ClienteHttp http;
    private final JsonMapper json;
    private final String url;

    Identidad(ClienteHttp http, JsonMapper json, @Value("${parqueo.identidad-url}") String url) {
        this.http = http;
        this.json = json;
        this.url = url;
    }

    public Encargado perfil(String authorization) {
        if (authorization == null || authorization.isEmpty()) {
            throw ErrorApi.noAutorizado("Sesión no válida");
        }
        return consultar("/auth/perfil", authorization, Encargado.class);
    }

    public List<Cuenta> cuentas(String authorization) {
        return List.of(consultar("/auth/admin/usuarios", authorization, Cuenta[].class));
    }

    private <T> T consultar(String ruta, String authorization, Class<T> tipo) {
        HttpResponse<String> respuesta;
        try {
            respuesta = http.leer(url + ruta, authorization).join();
            if (ClienteHttp.correcta(respuesta)) return json.readValue(respuesta.body(), tipo);
        } catch (CompletionException | JacksonException error) {
            throw ErrorApi.noDisponible("Identidad no disponible");
        }
        if (respuesta.statusCode() == 401) throw ErrorApi.noAutorizado("Sesión no válida");
        throw ErrorApi.noDisponible("Identidad no disponible");
    }
}
