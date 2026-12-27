package com.smartpark.parqueo.mensualidades;

import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.estancias.Estancia;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** What a monthly pass covers. A pass is in force from its start until its end. */
@Component
public class Coberturas {

    private final JdbcClient db;

    Coberturas(JdbcClient db) {
        this.db = db;
    }

    /** Whether the vehicle had a pass in force at that moment (RF-22). */
    public boolean cubre(UUID idVehiculo, Instant momento) {
        return db.sql("""
                        SELECT EXISTS (SELECT 1 FROM mensualidad WHERE id_vehiculo = :vehiculo
                                       AND fecha_inicio <= :momento AND fecha_fin > :momento)""")
                .param("vehiculo", idVehiculo)
                .param("momento", Tiempo.parametro(momento))
                .query(Boolean.class)
                .single();
    }

    /** Until when a pass covers the stay: empty when it came in without one. */
    public Optional<Instant> finCobertura(Estancia estancia) {
        return estancia.esMensual() ? finVigencia(estancia.idVehiculo()) : Optional.empty();
    }

    public boolean cubreAhora(Estancia estancia) {
        return finCobertura(estancia).filter(fin -> fin.isAfter(Tiempo.ahora())).isPresent();
    }

    /** End of the last pass of the vehicle; empty when it never had one. */
    Optional<Instant> finVigencia(UUID idVehiculo) {
        return db.sql("""
                        SELECT fecha_fin FROM mensualidad WHERE id_vehiculo = :vehiculo
                        ORDER BY fecha_fin DESC LIMIT 1""")
                .param("vehiculo", idVehiculo)
                .query(Coberturas::leerFin)
                .optional();
    }

    private static Instant leerFin(ResultSet fila, int n) throws SQLException {
        return Tiempo.leer(fila, "fecha_fin");
    }
}
