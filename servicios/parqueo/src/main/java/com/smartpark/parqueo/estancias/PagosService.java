package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.auditoria.Auditoria;
import com.smartpark.parqueo.auditoria.Auditoria.Origen;
import com.smartpark.parqueo.comun.Dinero;
import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.mensualidades.Coberturas;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class PagosService {

    record Dentro(
            UUID idEstancia,
            String codigo,
            String placa,
            boolean esProvisional,
            String descripcion,
            String estado,
            String ocupacion,
            String puesto,
            Instant fechaHoraIngreso,
            BigDecimal pagado,
            Instant fechaLimiteSalida,
            boolean esMensual,
            boolean esContingencia,
            Instant mensualidadHasta) {}

    record Liquidacion(
            long minutos,
            long fracciones,
            BigDecimal total,
            BigDecimal pagado,
            BigDecimal pendiente,
            BigDecimal valorFraccion,
            int minutosFraccion,
            Instant fechaHoraCorte) {}

    private final JdbcClient db;
    private final TransactionTemplate transaccion;
    private final EstanciasService estancias;
    private final Tarifas tarifas;
    private final Coberturas mensualidades;
    private final Auditoria auditoria;

    PagosService(
            JdbcClient db,
            TransactionTemplate transaccion,
            EstanciasService estancias,
            Tarifas tarifas,
            Coberturas mensualidades,
            Auditoria auditoria) {
        this.db = db;
        this.transaccion = transaccion;
        this.estancias = estancias;
        this.tarifas = tarifas;
        this.mensualidades = mensualidades;
        this.auditoria = auditoria;
    }

    /** Vehicles inside, for the payment and exit panels. */
    List<Dentro> estanciasDentro() {
        return db.sql("""
                        SELECT e.*, v.placa, v.es_provisional, v.descripcion, p.codigo AS puesto,
                          (SELECT COALESCE(sum(monto), 0) FROM pago WHERE id_estancia = e.id_estancia) AS pagado,
                          (SELECT max(fecha_fin) FROM mensualidad
                           WHERE id_vehiculo = e.id_vehiculo AND e.es_mensual) AS mensualidad_hasta
                        FROM estancia e
                        JOIN vehiculo v ON v.id_vehiculo = e.id_vehiculo
                        LEFT JOIN puesto p ON p.id_puesto = COALESCE(e.id_puesto_ocupado, e.id_puesto_asignado)
                        WHERE e.estado IN ('ACTIVA', 'PAGADA')
                        ORDER BY e.fecha_hora_ingreso""")
                .query((fila, n) -> new Dentro(
                        fila.getObject("id_estancia", UUID.class),
                        fila.getString("codigo"),
                        fila.getString("placa"),
                        fila.getBoolean("es_provisional"),
                        fila.getString("descripcion"),
                        fila.getString("estado"),
                        fila.getString("ocupacion"),
                        fila.getString("puesto"),
                        Tiempo.leer(fila, "fecha_hora_ingreso"),
                        fila.getBigDecimal("pagado"),
                        Tiempo.leer(fila, "fecha_limite_salida"),
                        fila.getBoolean("es_mensual"),
                        fila.getBoolean("es_contingencia"),
                        Tiempo.leer(fila, "mensualidad_hasta")))
                .list();
    }

    /** RF-09 and RN-08: what is owed now. Stops the time while it is collected. */
    Liquidacion liquidar(UUID id) {
        return transaccion.execute(estado -> {
            var estancia = bloquearPorCobrar(id);
            var ahora = Tiempo.ahora();
            if (estancia.estado() == EstadoEstancia.PAGADA && !ahora.isAfter(estancia.fechaLimiteSalida())) {
                throw ErrorApi.conflicto("YA_PAGADA", "La estancia ya está pagada");
            }
            db.sql("UPDATE estancia SET fecha_hora_corte = :ahora WHERE id_estancia = :id")
                    .param("ahora", Tiempo.parametro(ahora))
                    .param("id", id)
                    .update();
            return calcular(estancia, ahora, tarifas.vigenteEn(ahora));
        });
    }

    /** RF-10: the attendant confirms the exact amount was paid. */
    VistaEstancia confirmar(UUID id, Peticiones.Pago dto, Encargado encargado) {
        transaccion.executeWithoutResult(estado -> {
            var estancia = bloquearPorCobrar(id);
            var corte = estancia.fechaHoraCorte();
            if (corte == null) throw sinLiquidacion();
            // The rate in force at the cut: a later change does not alter the amount the
            // attendant already told the driver.
            var tarifa = tarifas.vigenteEn(corte);
            var cobro = calcular(estancia, corte, tarifa);
            // The grace period counts from the cut, so an old one would leave no time.
            var limite = corte.plus(Duration.ofMinutes(tarifa.minutosGracia()));
            if (limite.isBefore(Tiempo.ahora())) throw sinLiquidacion();
            if (dto.monto().compareTo(cobro.pendiente()) != 0) {
                throw ErrorApi.conflicto(
                        "MONTO_NO_COINCIDE", "El valor a pagar es " + Dinero.texto(cobro.pendiente()));
            }
            db.sql("""
                            INSERT INTO pago (id_estancia, id_tarifa, minutos_cobrados, monto, metodo, referencia)
                            VALUES (:id, :tarifa, :minutos, :monto, :metodo, :referencia)""")
                    .param("id", id)
                    .param("tarifa", tarifa.idTarifa())
                    .param("minutos", cobro.minutos())
                    .param("monto", dto.monto())
                    .param("metodo", dto.metodo())
                    .param("referencia", dto.referencia())
                    .update();
            db.sql("""
                            UPDATE estancia SET estado = 'PAGADA', fecha_hora_corte = NULL,
                              fecha_limite_salida = :limite
                            WHERE id_estancia = :id""")
                    .param("limite", Tiempo.parametro(limite))
                    .param("id", id)
                    .update();
            auditoria.estancia(
                    "PAGO_CONFIRMADO",
                    id,
                    Origen.ENCARGADO,
                    encargado,
                    "USD " + Dinero.texto(dto.monto()) + ", " + dto.metodo());
        });
        return estancias.ver(id);
    }

    private static ErrorApi sinLiquidacion() {
        return ErrorApi.conflicto("SIN_LIQUIDACION", "Primero hay que calcular el valor a pagar");
    }

    /** Locks a stay inside that no monthly pass covers now. */
    private Estancia bloquearPorCobrar(UUID id) {
        var estancia = estancias.bloquearDentro(id);
        if (mensualidades.cubreAhora(estancia)) {
            throw ErrorApi.conflicto("MENSUALIDAD_VIGENTE", "La mensualidad cubre esta estancia");
        }
        return estancia;
    }

    /**
     * Always from the entry time, or from the end of the monthly pass that covered it
     * (RN-11). What was already paid is subtracted (RN-08).
     */
    private Liquidacion calcular(Estancia estancia, Instant corte, Tarifa tarifa) {
        var ingreso = estancia.fechaHoraIngreso();
        var desde = mensualidades.finCobertura(estancia).filter(fin -> fin.isAfter(ingreso)).orElse(ingreso);
        var cobro = Cobro.calcular(desde, corte, tarifa.minutosFraccion(), tarifa.valorFraccion());
        var pagado = db.sql("SELECT COALESCE(sum(monto), 0) FROM pago WHERE id_estancia = :id")
                .param("id", estancia.idEstancia())
                .query(BigDecimal.class)
                .single();
        return new Liquidacion(
                cobro.minutos(),
                cobro.fracciones(),
                cobro.total(),
                pagado,
                cobro.total().subtract(pagado).max(BigDecimal.ZERO),
                tarifa.valorFraccion(),
                tarifa.minutosFraccion(),
                corte);
    }
}
