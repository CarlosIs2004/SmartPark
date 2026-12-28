package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.comun.Tiempo;
import java.util.HashMap;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Images of the entrance and exit cameras. The attendant reads the plate in the first
 * (RF-02) and compares both when the vehicle has no plate (RF-11).
 */
@Service
class Imagenes {

    enum Momento {
        ENTRADA,
        SALIDA
    }

    record DeEstancia(byte[] entrada, byte[] salida) {

        /** The exit image is missing and there is one of the entrance to compare it with. */
        boolean faltaComparar() {
            return entrada != null && salida == null;
        }
    }

    private final JdbcClient db;

    Imagenes(JdbcClient db) {
        this.db = db;
    }

    /** A reading made of text only has no image: null leaves everything as it is. */
    void guardar(UUID idEstancia, Momento momento, byte[] contenido) {
        if (contenido == null) return;
        db.sql("""
                        INSERT INTO imagen_estancia (id_estancia, momento, contenido, fecha_hora)
                        VALUES (:id, :momento, :contenido, :ahora)
                        ON CONFLICT (id_estancia, momento) DO UPDATE
                        SET contenido = EXCLUDED.contenido, fecha_hora = EXCLUDED.fecha_hora""")
                .param("id", idEstancia)
                .param("momento", momento.name())
                .param("contenido", contenido)
                .param("ahora", Tiempo.parametro(Tiempo.ahora()))
                .update();
    }

    DeEstancia ver(UUID idEstancia) {
        var porMomento = new HashMap<Momento, byte[]>();
        db.sql("SELECT momento, contenido FROM imagen_estancia WHERE id_estancia = :id")
                .param("id", idEstancia)
                .query(fila -> {
                    porMomento.put(Momento.valueOf(fila.getString("momento")), fila.getBytes("contenido"));
                });
        return new DeEstancia(porMomento.get(Momento.ENTRADA), porMomento.get(Momento.SALIDA));
    }

    void borrar(UUID idEstancia) {
        db.sql("DELETE FROM imagen_estancia WHERE id_estancia = :id")
                .param("id", idEstancia)
                .update();
    }
}
