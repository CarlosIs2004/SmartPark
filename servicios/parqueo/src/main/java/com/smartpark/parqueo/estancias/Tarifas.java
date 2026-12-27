package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.comun.Tiempo;
import java.time.Instant;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
public class Tarifas {

    private static final String COLUMNAS = """
            SELECT id_tarifa, valor_fraccion, minutos_fraccion, valor_mensualidad,
                   minutos_reserva, minutos_gracia
            FROM tarifa
            """;

    private final JdbcClient db;

    Tarifas(JdbcClient db) {
        this.db = db;
    }

    public Tarifa vigente() {
        return db.sql(COLUMNAS + "WHERE vigente_hasta IS NULL").query(Tarifa.class).single();
    }

    /** The rate that was in force at that moment. */
    Tarifa vigenteEn(Instant momento) {
        return db.sql(COLUMNAS + """
                        WHERE vigente_hasta IS NULL OR vigente_hasta > :momento
                        ORDER BY vigente_desde LIMIT 1""")
                .param("momento", Tiempo.parametro(momento))
                .query(Tarifa.class)
                .single();
    }
}
