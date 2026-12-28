package com.smartpark.parqueo.mensualidades;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.acceso.Identidad;
import com.smartpark.parqueo.auditoria.Auditoria;
import com.smartpark.parqueo.auditoria.Auditoria.Origen;
import com.smartpark.parqueo.comun.Dinero;
import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.estancias.Placa;
import com.smartpark.parqueo.estancias.Tarifas;
import com.smartpark.parqueo.estancias.Vehiculos;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class MensualidadesService {

    record Mensualidad(
            UUID idMensualidad,
            String placa,
            String username,
            BigDecimal valor,
            Instant fechaInicio,
            Instant fechaFin,
            boolean vigente) {}

    private static final String CONSULTA = "SELECT m.*, v.placa FROM mensualidad m JOIN vehiculo v USING (id_vehiculo) ";

    private final JdbcClient db;
    private final TransactionTemplate transaccion;
    private final Identidad identidad;
    private final Vehiculos vehiculos;
    private final Tarifas tarifas;
    private final Coberturas coberturas;
    private final Auditoria auditoria;

    MensualidadesService(
            JdbcClient db,
            TransactionTemplate transaccion,
            Identidad identidad,
            Vehiculos vehiculos,
            Tarifas tarifas,
            Coberturas coberturas,
            Auditoria auditoria) {
        this.db = db;
        this.transaccion = transaccion;
        this.identidad = identidad;
        this.vehiculos = vehiculos;
        this.tarifas = tarifas;
        this.coberturas = coberturas;
        this.auditoria = auditoria;
    }

    /** RF-21: one month from the payment, only for verified accounts. */
    Mensualidad registrar(MensualidadDto dto, Encargado encargado, String authorization) {
        var placa = Placa.normalizar(dto.placa());
        if (placa == null) throw ErrorApi.datosInvalidos("Placa inválida");
        var cuenta = cuentaVerificada(dto.username(), authorization);

        UUID id = transaccion.execute(estado -> {
            var idVehiculo = vehiculos.registrar(placa);
            if (coberturas.finVigencia(idVehiculo).filter(fin -> fin.isAfter(Tiempo.ahora())).isPresent()) {
                throw ErrorApi.conflicto("MENSUALIDAD_VIGENTE", "La placa ya tiene una mensualidad vigente");
            }
            var valor = tarifas.vigente().valorMensualidad();
            // PostgreSQL adds the month: 31 January ends on the last day of February. In UTC,
            // because the session takes the time zone of the server.
            var nueva = db.sql("""
                            INSERT INTO mensualidad (id_vehiculo, id_usuario, username, fecha_inicio,
                              fecha_fin, valor, metodo_pago, referencia)
                            VALUES (:vehiculo, :usuario, :username, date_trunc('milliseconds', now()),
                              date_trunc('milliseconds',
                                (now() AT TIME ZONE 'UTC' + interval '1 month') AT TIME ZONE 'UTC'),
                              :valor, :metodo, :referencia)
                            RETURNING id_mensualidad""")
                    .param("vehiculo", idVehiculo)
                    .param("usuario", cuenta.idUsuario())
                    .param("username", cuenta.username())
                    .param("valor", valor)
                    .param("metodo", dto.metodo())
                    .param("referencia", dto.referencia())
                    .query(UUID.class)
                    .single();
            auditoria.registrar(
                    "MENSUALIDAD_REGISTRADA",
                    "MENSUALIDAD",
                    nueva,
                    Origen.ENCARGADO,
                    encargado,
                    placa + ", USD " + Dinero.texto(valor) + ", " + dto.metodo());
            return nueva;
        });
        return db.sql(CONSULTA + "WHERE m.id_mensualidad = :id")
                .param("id", id)
                .query(MensualidadesService::leer)
                .single();
    }

    List<Mensualidad> listar() {
        return db.sql(CONSULTA + "ORDER BY m.fecha_fin DESC").query(MensualidadesService::leer).list();
    }

    /** Passes of one account, for the driver (P-00). */
    List<Mensualidad> deUsuario(UUID idUsuario) {
        return db.sql(CONSULTA + "WHERE m.id_usuario = :usuario ORDER BY m.fecha_fin DESC")
                .param("usuario", idUsuario)
                .query(MensualidadesService::leer)
                .list();
    }

    private Identidad.Cuenta cuentaVerificada(String username, String authorization) {
        var cuenta = identidad.cuentas(authorization).stream()
                .filter(c -> username.equals(c.username()))
                .findFirst()
                .orElseThrow(() -> ErrorApi.noEncontrado("Cuenta no encontrada"));
        if (!Boolean.TRUE.equals(cuenta.correoVerificado())) {
            throw ErrorApi.conflicto("CUENTA_NO_VERIFICADA", "La cuenta todavía no está verificada");
        }
        return cuenta;
    }

    private static Mensualidad leer(ResultSet fila, int n) throws SQLException {
        var fin = Tiempo.leer(fila, "fecha_fin");
        return new Mensualidad(
                fila.getObject("id_mensualidad", UUID.class),
                fila.getString("placa"),
                fila.getString("username"),
                fila.getBigDecimal("valor"),
                Tiempo.leer(fila, "fecha_inicio"),
                fin,
                fin.isAfter(Tiempo.ahora()));
    }
}
