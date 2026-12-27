package com.smartpark.parqueo.mapa;

import com.smartpark.parqueo.comun.ClienteHttp;
import com.smartpark.parqueo.comun.ErrorApi;
import jakarta.annotation.PostConstruct;
import java.math.BigDecimal;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Talks to the Mapas microservice (servicios/mapas), owner of the plan and of the
 * nearest order. Mapas and Parqueo generate their ids separately, so they match
 * zones by name and spots by code. Without MAPAS_URL, Parqueo uses its own copy of
 * the plan: that is how its isolated tests run.
 *
 * <p>The last good plan stays in memory and answers every request, so Parqueo keeps
 * assigning spots when Mapas is slow or down (Plan_Microservicios, rule 7).
 */
@Component
public class MapasCliente {

    /** GET /plano of Mapas: no spot states, no driver data. */
    public record Plano(List<ZonaDelPlano> zonas, List<PuestoDelPlano> puestos, Map<String, List<String>> cercania) {}

    public record ZonaDelPlano(
            String idZona, String nombre, boolean esDestino, BigDecimal coordX, BigDecimal coordY) {}

    public record PuestoDelPlano(String codigo, String zona, BigDecimal coordX, BigDecimal coordY) {}

    private static final Logger REGISTRO = LoggerFactory.getLogger(MapasCliente.class);

    private final ClienteHttp http;
    private final JsonMapper json;
    private final String url;
    private final long nanosEntreConsultas;

    private volatile Plano copia;
    private long ultimaConsulta;
    private CompletableFuture<Plano> enCurso;

    MapasCliente(
            ClienteHttp http,
            JsonMapper json,
            @Value("${parqueo.mapas-url}") String url,
            // The plan hardly ever changes: once loaded, Mapas is asked at most this often.
            @Value("${parqueo.mapas-renovar-ms}") long msEntreConsultas) {
        this.http = http;
        this.json = json;
        this.url = url;
        this.nanosEntreConsultas = msEntreConsultas * 1_000_000;
    }

    public boolean activo() {
        return !url.isBlank();
    }

    /** Loads the copy in the background: Parqueo starts even without Mapas. */
    @PostConstruct
    void cargar() {
        if (activo()) renovar();
    }

    /** The copy, renewed in the background; waits for Mapas only without one. */
    public Plano plano() {
        var actual = copia;
        if (actual != null) {
            if (tocaRenovar()) renovar();
            return actual;
        }
        try {
            return consultar().join();
        } catch (CompletionException error) {
            throw ErrorApi.noDisponible("Mapas no disponible");
        }
    }

    /** Spot codes from nearest to farthest; empty when the zone is no destination. */
    public List<String> cercania(String nombreZona) {
        var plano = plano();
        return plano.zonas().stream()
                .filter(zona -> zona.nombre().equals(nombreZona) && zona.esDestino())
                .findFirst()
                .map(zona -> plano.cercania().get(zona.idZona()))
                .orElse(List.of());
    }

    private synchronized boolean tocaRenovar() {
        return System.nanoTime() - ultimaConsulta >= nanosEntreConsultas;
    }

    private void renovar() {
        consultar().whenComplete((plano, error) -> {
            if (error == null) return;
            REGISTRO.warn(
                    copia != null
                            ? "Mapas no disponible: se usa la última copia del plano"
                            : "Mapas no disponible: todavía no hay una copia del plano");
        });
    }

    /** One request at a time, shared by everyone who needs the plan meanwhile. */
    private synchronized CompletableFuture<Plano> consultar() {
        if (enCurso != null && !enCurso.isDone()) return enCurso;
        ultimaConsulta = System.nanoTime();
        enCurso = http.leer(url + "/plano", null).thenApply(this::guardar);
        return enCurso;
    }

    private Plano guardar(HttpResponse<String> respuesta) {
        var plano = ClienteHttp.correcta(respuesta) ? json.readValue(respuesta.body(), Plano.class) : null;
        if (plano == null || plano.zonas() == null || plano.puestos() == null || plano.cercania() == null) {
            throw new IllegalStateException("Respuesta no válida de Mapas");
        }
        copia = plano;
        return plano;
    }
}
