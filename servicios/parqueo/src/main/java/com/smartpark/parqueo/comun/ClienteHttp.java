package com.smartpark.parqueo.comun;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpResponse.BodyHandlers;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.springframework.stereotype.Component;

/** Reads from the other microservices. No answer takes longer than three seconds. */
@Component
public class ClienteHttp {

    private static final long SEGUNDOS_MAXIMO = 3;

    private final HttpClient http = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    /** Any failure, a malformed address included, arrives through the future. */
    public CompletableFuture<HttpResponse<String>> leer(String url, String authorization) {
        try {
            var peticion = HttpRequest.newBuilder(URI.create(url));
            if (authorization != null) peticion.header("Authorization", authorization);
            var respuesta = http.sendAsync(peticion.build(), BodyHandlers.ofString());
            // The limit covers the body too, unlike HttpRequest.timeout.
            var conLimite = respuesta.copy().orTimeout(SEGUNDOS_MAXIMO, TimeUnit.SECONDS);
            conLimite.whenComplete((listo, error) -> {
                if (error != null) respuesta.cancel(true);
            });
            return conLimite;
        } catch (IllegalArgumentException error) {
            return CompletableFuture.failedFuture(error);
        }
    }

    public static boolean correcta(HttpResponse<?> respuesta) {
        return respuesta.statusCode() / 100 == 2;
    }
}
