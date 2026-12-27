package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.mapa.EstadoPuesto;
import com.smartpark.parqueo.mapa.Puesto;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** State of the spots. Every method works in the caller's transaction. */
@Component
class Puestos {

    /** Arbitrary key shared by every transaction that takes a free spot. */
    private static final int CANDADO_ASIGNACION = 7_201;

    private static final String CONSULTA = """
            SELECT p.id_puesto, p.codigo, z.nombre AS zona, p.coord_x, p.coord_y,
                   p.radio_validacion_m, p.estado
            FROM puesto p JOIN zona z USING (id_zona)
            """;

    private final JdbcClient db;

    Puestos(JdbcClient db) {
        this.db = db;
    }

    static ErrorApi noDisponible() {
        return ErrorApi.conflicto("PUESTO_NO_DISPONIBLE", "El puesto no está disponible");
    }

    /** Until commit, nobody else can take a spot this transaction read as free. */
    void bloquearAsignaciones() {
        db.sql("SELECT pg_advisory_xact_lock(:candado)")
                .param("candado", CANDADO_ASIGNACION)
                .query(fila -> {});
    }

    /**
     * Assignments run one at a time, so two drivers can never read the same spot as
     * free. The unique index on open stays is the second barrier (OBJ-03).
     */
    Optional<UUID> reservarPrimeroLibre(List<UUID> cercanos) {
        bloquearAsignaciones();
        var libres = new HashSet<>(db.sql("SELECT id_puesto FROM puesto WHERE estado = 'DISPONIBLE'")
                .query(UUID.class)
                .list());
        var elegido = cercanos.stream().filter(libres::contains).findFirst();
        elegido.ifPresent(id -> cambiarEstado(id, EstadoPuesto.EN_RESERVA));
        return elegido;
    }

    void cambiarEstado(UUID id, EstadoPuesto estado) {
        db.sql("UPDATE puesto SET estado = :estado WHERE id_puesto = :id")
                .param("estado", estado.name())
                .param("id", id)
                .update();
    }

    Puesto porCodigo(String codigo) {
        return db.sql(CONSULTA + "WHERE p.codigo = :codigo")
                .param("codigo", codigo)
                .query(Puesto.class)
                .optional()
                .orElseThrow(() -> ErrorApi.noEncontrado("Puesto no encontrado"));
    }

    Puesto porId(UUID id) {
        return db.sql(CONSULTA + "WHERE p.id_puesto = :id")
                .param("id", id)
                .query(Puesto.class)
                .single();
    }

    boolean hayDisponibles() {
        return db.sql("SELECT EXISTS (SELECT 1 FROM puesto WHERE estado = 'DISPONIBLE')")
                .query(Boolean.class)
                .single();
    }

    /** Whether an open stay holds the spot, whatever its state on the map. */
    boolean tieneDueno(UUID id) {
        return db.sql("""
                        SELECT EXISTS (
                          SELECT 1 FROM estancia
                          WHERE COALESCE(id_puesto_ocupado, id_puesto_asignado) = :id
                            AND estado IN ('SOLICITADA', 'ACTIVA', 'PAGADA')
                            AND ocupacion <> 'NO_CONFIRMADA')""")
                .param("id", id)
                .query(Boolean.class)
                .single();
    }
}
