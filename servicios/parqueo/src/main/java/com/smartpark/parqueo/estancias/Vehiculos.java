package com.smartpark.parqueo.estancias;

import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
public class Vehiculos {

    record Vehiculo(String placa, boolean esProvisional) {}

    private final JdbcClient db;

    Vehiculos(JdbcClient db) {
        this.db = db;
    }

    /**
     * Finds or registers the vehicle of a plate. It also locks its row, so two
     * operations on the same plate run one after another.
     */
    public UUID registrar(String placa) {
        return db.sql("""
                        INSERT INTO vehiculo (placa) VALUES (:placa)
                        ON CONFLICT (placa) DO UPDATE SET placa = EXCLUDED.placa
                        RETURNING id_vehiculo""")
                .param("placa", placa)
                .query(UUID.class)
                .single();
    }

    /** Vehicle without a plate, known by its SP-number and its description. */
    UUID registrarProvisional(String placa, String descripcion) {
        return db.sql("""
                        INSERT INTO vehiculo (placa, es_provisional, descripcion)
                        VALUES (:placa, TRUE, :descripcion) RETURNING id_vehiculo""")
                .param("placa", placa)
                .param("descripcion", descripcion)
                .query(UUID.class)
                .single();
    }

    String siguientePlacaProvisional() {
        return "SP-" + db.sql("SELECT nextval('vehiculo_provisional_seq')").query(Long.class).single();
    }

    Vehiculo ver(UUID id) {
        return db.sql("SELECT placa, es_provisional FROM vehiculo WHERE id_vehiculo = :id")
                .param("id", id)
                .query(Vehiculo.class)
                .single();
    }
}
