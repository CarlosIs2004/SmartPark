package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.mapa.EstadoPuesto;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * Operations on a stay shared by the entrance, the driver and the timers. Those that
 * change it work in the caller's transaction.
 */
@Service
class EstanciasService {

    private final JdbcClient db;
    private final Puestos puestos;
    private final Imagenes imagenes;

    EstanciasService(JdbcClient db, Puestos puestos, Imagenes imagenes) {
        this.db = db;
        this.puestos = puestos;
        this.imagenes = imagenes;
    }

    /** Locks the stay, so concurrent changes to it run one after another. */
    Estancia bloquear(UUID id) {
        return db.sql("SELECT * FROM estancia WHERE id_estancia = :id FOR UPDATE")
                .param("id", id)
                .query(Estancia::leer)
                .optional()
                .orElseThrow(() -> ErrorApi.noEncontrado("Estancia no encontrada"));
    }

    Estancia bloquearDentro(UUID id) {
        var estancia = bloquear(id);
        if (!estancia.estaDentro()) {
            throw ErrorApi.conflicto("El vehículo no está en el parqueadero");
        }
        return estancia;
    }

    VistaEstancia ver(UUID id) {
        return db.sql(VistaEstancia.CONSULTA)
                .param("id", id)
                .query(VistaEstancia::leer)
                .optional()
                .orElseThrow(() -> ErrorApi.noEncontrado("Estancia no encontrada"));
    }

    /**
     * Closes what was open about where this vehicle is. Reports about the spot itself
     * stay open until the attendant solves them, and so does a repeated plate: knowing
     * the spot does not tell which vehicle has the real one.
     */
    void resolverUbicacion(UUID id, String solucion) {
        resolverAlertas(id, solucion, false);
    }

    private void resolverAlertas(UUID id, String solucion, boolean salio) {
        db.sql("""
                        UPDATE incidencia
                        SET estado = 'RESUELTA', solucion = :solucion, fecha_resolucion = :ahora
                        WHERE id_estancia = :id AND estado <> 'RESUELTA'
                          AND (origen = 'SISTEMA' OR tipo = 'UBICACION_NO_VALIDADA')
                          AND (tipo <> 'PLACA_YA_DENTRO' OR :salio)""")
                .param("solucion", solucion)
                .param("salio", salio)
                .param("ahora", Tiempo.parametro(Tiempo.ahora()))
                .param("id", id)
                .update();
    }

    void borrarUbicacion(UUID id) {
        db.sql("DELETE FROM ubicacion_temporal WHERE id_estancia = :id").param("id", id).update();
    }

    /** Cancels the stay, frees its spot and revokes the driver's access. */
    void cancelar(Estancia estancia, MotivoCierre motivo) {
        db.sql("UPDATE estancia SET estado = 'CANCELADA', motivo_cierre = :motivo WHERE id_estancia = :id")
                .param("motivo", motivo.name())
                .param("id", estancia.idEstancia())
                .update();
        if (estancia.idPuestoAsignado() != null) {
            puestos.cambiarEstado(estancia.idPuestoAsignado(), EstadoPuesto.DISPONIBLE);
        }
        imagenes.borrar(estancia.idEstancia());
        revocarAcceso(estancia.idEstancia());
    }

    /** RF-12: ends the stay, frees the spot it holds and revokes the QR. */
    void cerrar(Estancia estancia) {
        var id = estancia.idEstancia();
        db.sql("""
                        UPDATE estancia SET estado = 'CERRADA', motivo_cierre = 'SALIDA_REGISTRADA',
                          fecha_hora_salida = :ahora
                        WHERE id_estancia = :id""")
                .param("ahora", Tiempo.parametro(Tiempo.ahora()))
                .param("id", id)
                .update();
        if (estancia.puestoRetenido() != null) {
            puestos.cambiarEstado(estancia.puestoRetenido(), EstadoPuesto.DISPONIBLE);
        }
        borrarUbicacion(id);
        imagenes.borrar(id);
        resolverAlertas(id, "El vehículo salió", true);
        revocarAcceso(id);
    }

    private void revocarAcceso(UUID id) {
        db.sql("UPDATE sesion_qr SET estado = 'REVOCADA', fecha_revocacion = :ahora WHERE id_estancia = :id")
                .param("ahora", Tiempo.parametro(Tiempo.ahora()))
                .param("id", id)
                .update();
    }
}
