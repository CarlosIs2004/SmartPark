package com.smartpark.parqueo.mapa;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
public class MapaService {

    public record Mapa(Map<EstadoPuesto, Integer> resumen, List<Zona> zonas, List<Puesto> puestos) {}

    private final JdbcClient db;
    private final MapasCliente mapas;

    MapaService(JdbcClient db, MapasCliente mapas) {
        this.db = db;
        this.mapas = mapas;
    }

    /** Parking plan with the current state of every spot. Holds no driver data. */
    public Mapa obtener() {
        // Asked first: no database connection is held while Mapas answers.
        var plano = mapas.activo() ? mapas.plano() : null;
        var zonas = zonasActivas();
        var puestos = puestos();
        var resumen = new EnumMap<EstadoPuesto, Integer>(EstadoPuesto.class);
        for (var estado : EstadoPuesto.values()) resumen.put(estado, 0);
        for (var puesto : puestos) resumen.merge(puesto.estado(), 1, Integer::sum);
        return plano == null ? new Mapa(resumen, zonas, puestos) : combinar(plano, resumen, zonas, puestos);
    }

    /**
     * Spot ids ordered from nearest to farthest from a destination, whatever their
     * state. Empty when the zone is not a destination.
     */
    public List<UUID> puestosPorCercania(UUID idZona) {
        if (mapas.activo()) return cercaniaDeMapas(idZona);
        return db.sql("SELECT id_puesto FROM cercania WHERE id_zona = :zona ORDER BY orden")
                .param("zona", idZona)
                .query(UUID.class)
                .list();
    }

    /** Location radius of the spots. The attendant sets one value for all. */
    public int radio() {
        return db.sql("SELECT max(radio_validacion_m) FROM puesto").query(Integer.class).single();
    }

    public void fijarRadio(int metros) {
        db.sql("UPDATE puesto SET radio_validacion_m = :metros WHERE radio_validacion_m <> :metros")
                .param("metros", metros)
                .update();
    }

    /**
     * Geometry from Mapas; ids, state and radius of each spot from Parqueo, so the web
     * keeps sending Parqueo's ids. Only what both services know is shown.
     */
    private static Mapa combinar(
            MapasCliente.Plano plano, Map<EstadoPuesto, Integer> resumen, List<Zona> zonas, List<Puesto> puestos) {
        var zonaPorNombre = zonas.stream().collect(Collectors.toMap(Zona::nombre, Function.identity()));
        var puestoPorCodigo = puestos.stream().collect(Collectors.toMap(Puesto::codigo, Function.identity()));
        return new Mapa(
                resumen,
                plano.zonas().stream()
                        .filter(z -> zonaPorNombre.containsKey(z.nombre()))
                        .map(z -> {
                            var propia = zonaPorNombre.get(z.nombre());
                            return new Zona(
                                    propia.idZona(), z.nombre(), propia.esDestino(), z.coordX(), z.coordY());
                        })
                        .toList(),
                plano.puestos().stream()
                        .filter(p -> puestoPorCodigo.containsKey(p.codigo()))
                        .map(p -> puestoPorCodigo.get(p.codigo()).con(p))
                        .toList());
    }

    /** Mapas gives the order by spot code; Parqueo reserves by its own ids. */
    private List<UUID> cercaniaDeMapas(UUID idZona) {
        var zona = zonasActivas().stream().filter(z -> z.idZona().equals(idZona)).findFirst();
        if (zona.isEmpty()) return List.of();
        var porCodigo = puestos().stream().collect(Collectors.toMap(Puesto::codigo, Puesto::idPuesto));
        return mapas.cercania(zona.get().nombre()).stream()
                .map(porCodigo::get)
                .filter(Objects::nonNull)
                .toList();
    }

    private List<Zona> zonasActivas() {
        return db.sql("""
                        SELECT id_zona, nombre, es_destino, coord_x, coord_y
                        FROM zona WHERE estado = 'ACTIVA' ORDER BY nombre""")
                .query(Zona.class)
                .list();
    }

    private List<Puesto> puestos() {
        return db.sql("""
                        SELECT p.id_puesto, p.codigo, z.nombre AS zona, p.coord_x, p.coord_y,
                               p.radio_validacion_m, p.estado
                        FROM puesto p JOIN zona z USING (id_zona) ORDER BY p.codigo""")
                .query(Puesto.class)
                .list();
    }
}
