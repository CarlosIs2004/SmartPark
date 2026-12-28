package com.smartpark.parqueo.auditoria;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.comun.Tiempo;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Audit trail. It writes in the caller's transaction: the change and its trace commit together. */
@Component
public class Auditoria {

    public enum Origen {
        ENCARGADO,
        CONDUCTOR,
        SISTEMA,
        SIMULADO
    }

    public record Accion(
            UUID idRegistro,
            String accion,
            String detalle,
            String origen,
            UUID idUsuario,
            String codigoEstancia,
            Instant fechaHora) {}

    private final JdbcClient db;

    Auditoria(JdbcClient db) {
        this.db = db;
    }

    /** The user and the detail can be null. */
    public void estancia(String accion, UUID idEstancia, Origen origen, Encargado usuario, String detalle) {
        registrar(accion, "ESTANCIA", idEstancia, origen, usuario, detalle);
    }

    public void registrar(
            String accion, String entidad, UUID idAfectado, Origen origen, Encargado usuario, String detalle) {
        db.sql("""
                        INSERT INTO registro_auditoria
                          (accion, entidad_afectada, id_afectado, origen, id_usuario, detalle)
                        VALUES (:accion, :entidad, :afectado, :origen, :usuario, :detalle)""")
                .param("accion", accion)
                .param("entidad", entidad)
                .param("afectado", idAfectado)
                .param("origen", origen.name())
                .param("usuario", usuario == null ? null : usuario.idUsuario())
                .param("detalle", detalle)
                .update();
    }

    /** Last recorded actions, newest first (RNF-09). */
    public List<Accion> ultimas() {
        return db.sql("""
                        SELECT r.*, e.codigo
                        FROM registro_auditoria r LEFT JOIN estancia e ON e.id_estancia = r.id_afectado
                        ORDER BY r.fecha_hora DESC LIMIT 50""")
                .query((fila, n) -> new Accion(
                        fila.getObject("id_registro", UUID.class),
                        fila.getString("accion"),
                        fila.getString("detalle"),
                        fila.getString("origen"),
                        fila.getObject("id_usuario", UUID.class),
                        fila.getString("codigo"),
                        Tiempo.leer(fila, "fecha_hora")))
                .list();
    }
}
