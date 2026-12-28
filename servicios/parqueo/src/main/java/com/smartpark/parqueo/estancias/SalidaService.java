package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.auditoria.Auditoria;
import com.smartpark.parqueo.auditoria.Auditoria.Origen;
import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.mensualidades.Coberturas;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class SalidaService {

    private enum Rechazo {
        PLACA_NO_IDENTIFICADA("La placa no corresponde a un vehículo dentro"),
        PAGO_PENDIENTE("El pago no está confirmado"),
        GRACIA_VENCIDA("Venció el tiempo para salir; hay que recalcular el cobro"),
        INCIDENCIA_PENDIENTE("Hay una incidencia por revisar"),
        COMPROBACIONES_INCOMPLETAS("Faltan comprobaciones del vehículo sin placa");

        private final String mensaje;

        Rechazo(String mensaje) {
            this.mensaje = mensaje;
        }

        ErrorApi comoConflicto() {
            return ErrorApi.conflicto(name(), mensaje);
        }
    }

    private final JdbcClient db;
    private final TransactionTemplate transaccion;
    private final EstanciasService estancias;
    private final Vehiculos vehiculos;
    private final Coberturas mensualidades;
    private final Imagenes imagenes;
    private final Auditoria auditoria;

    SalidaService(
            JdbcClient db,
            TransactionTemplate transaccion,
            EstanciasService estancias,
            Vehiculos vehiculos,
            Coberturas mensualidades,
            Imagenes imagenes,
            Auditoria auditoria) {
        this.db = db;
        this.transaccion = transaccion;
        this.estancias = estancias;
        this.vehiculos = vehiculos;
        this.mensualidades = mensualidades;
        this.imagenes = imagenes;
        this.auditoria = auditoria;
    }

    Imagenes.DeEstancia imagenes(UUID id) {
        estancias.ver(id);
        return imagenes.ver(id);
    }

    /** RF-11: the exit camera sees a vehicle without a plate; the attendant compares. */
    VistaEstancia registrarImagen(UUID id, byte[] imagen, Encargado encargado) {
        transaccion.executeWithoutResult(estado -> {
            estancias.bloquearDentro(id);
            imagenes.guardar(id, Imagenes.Momento.SALIDA, imagen);
            auditoria.estancia("IMAGEN_SALIDA", id, Origen.SIMULADO, encargado, null);
        });
        return estancias.ver(id);
    }

    /**
     * RF-11: the exit camera read a plate; the gate opens only if all is right. The
     * image can be null, and stays for the attendant when the exit is rejected.
     */
    VistaEstancia registrarLectura(String lectura, byte[] imagen, Encargado encargado) {
        var id = db.sql("""
                        SELECT e.id_estancia FROM estancia e JOIN vehiculo v USING (id_vehiculo)
                        WHERE v.placa = :placa AND e.estado IN ('ACTIVA', 'PAGADA')""")
                .param("placa", Placa.normalizar(lectura))
                .query(UUID.class)
                .optional()
                .orElseThrow(Rechazo.PLACA_NO_IDENTIFICADA::comoConflicto);

        return autorizar(id, estancia -> {
            imagenes.guardar(id, Imagenes.Momento.SALIDA, imagen);
            var rechazo = faltaPago(estancia);
            if (rechazo == null && tieneIncidencias(id)) rechazo = Rechazo.INCIDENCIA_PENDIENTE;
            auditoria.estancia(
                    rechazo == null ? "SALIDA_AUTORIZADA" : "SALIDA_RECHAZADA",
                    id,
                    Origen.SIMULADO,
                    encargado,
                    rechazo == null ? "Lectura: " + lectura : rechazo.name());
            return rechazo;
        });
    }

    /** Vehicles the camera cannot identify, or with an incident (RF-11). */
    VistaEstancia autorizarManual(UUID id, Peticiones.SalidaManual dto, Encargado encargado) {
        return autorizar(id, estancia -> {
            var vehiculo = vehiculos.ver(estancia.idVehiculo());
            var rechazo = faltaPago(estancia);
            if (rechazo == null
                    && vehiculo.esProvisional()
                    && (!dto.comprobado() || imagenes.ver(id).faltaComparar())) {
                rechazo = Rechazo.COMPROBACIONES_INCOMPLETAS;
            }
            auditoria.estancia(
                    rechazo == null ? "SALIDA_MANUAL" : "SALIDA_RECHAZADA",
                    id,
                    Origen.ENCARGADO,
                    encargado,
                    rechazo == null ? vehiculo.placa() + ": " + dto.motivo() : rechazo.name());
            return rechazo;
        });
    }

    /** Closes the stay unless the review returns a reason not to. */
    private VistaEstancia autorizar(UUID id, Function<Estancia, Rechazo> revisar) {
        Rechazo rechazo = transaccion.execute(estado -> {
            var estancia = estancias.bloquearDentro(id);
            var motivo = revisar.apply(estancia);
            if (motivo == null) estancias.cerrar(estancia);
            return motivo;
        });
        // Thrown after the commit: the rejected attempt stays in the audit trail.
        if (rechazo != null) throw rechazo.comoConflicto();
        return estancias.ver(id);
    }

    /**
     * RN-07 and RN-08: nobody leaves without a confirmed payment still in time, except
     * under a monthly pass in force (RF-22). Null when nothing is owed.
     */
    private Rechazo faltaPago(Estancia estancia) {
        if (mensualidades.cubreAhora(estancia)) return null;
        if (estancia.estado() != EstadoEstancia.PAGADA) return Rechazo.PAGO_PENDIENTE;
        return Tiempo.ahora().isAfter(estancia.fechaLimiteSalida()) ? Rechazo.GRACIA_VENCIDA : null;
    }

    private boolean tieneIncidencias(UUID id) {
        return db.sql("""
                        SELECT EXISTS (SELECT 1 FROM incidencia
                                       WHERE id_estancia = :id AND estado <> 'RESUELTA')""")
                .param("id", id)
                .query(Boolean.class)
                .single();
    }
}
