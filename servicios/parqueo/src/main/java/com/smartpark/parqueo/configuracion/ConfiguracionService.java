package com.smartpark.parqueo.configuracion;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.auditoria.Auditoria;
import com.smartpark.parqueo.auditoria.Auditoria.Origen;
import com.smartpark.parqueo.comun.ErrorApi;
import com.smartpark.parqueo.comun.Tiempo;
import com.smartpark.parqueo.estancias.Tarifa;
import com.smartpark.parqueo.estancias.Tarifas;
import com.smartpark.parqueo.mapa.MapaService;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ConfiguracionService {

    record Valores(
            BigDecimal valorFraccion,
            int minutosFraccion,
            BigDecimal valorMensualidad,
            int minutosReserva,
            int minutosGracia,
            int radioValidacionM) {}

    private final JdbcClient db;
    private final Tarifas tarifas;
    private final MapaService mapa;
    private final Auditoria auditoria;

    ConfiguracionService(JdbcClient db, Tarifas tarifas, MapaService mapa, Auditoria auditoria) {
        this.db = db;
        this.tarifas = tarifas;
        this.mapa = mapa;
        this.auditoria = auditoria;
    }

    Valores ver() {
        Tarifa tarifa = tarifas.vigente();
        return new Valores(
                tarifa.valorFraccion(),
                tarifa.minutosFraccion(),
                tarifa.valorMensualidad(),
                tarifa.minutosReserva(),
                tarifa.minutosGracia(),
                mapa.radio());
    }

    /**
     * Past rates are kept: payments point to the one they were charged with. Each change
     * closes the rate in force and opens a new one.
     */
    @Transactional
    Valores cambiar(ConfiguracionDto dto, Encargado encargado) {
        // Two changes at once would both start from the same values. Reads go on.
        db.sql("LOCK TABLE tarifa IN SHARE ROW EXCLUSIVE MODE").update();
        var previa = ver();
        var cambios = new ArrayList<String>();
        var nueva = new Valores(
                elegir("valor_fraccion", dto.valorFraccion, previa.valorFraccion(), cambios),
                elegir("minutos_fraccion", dto.minutosFraccion, previa.minutosFraccion(), cambios),
                elegir("valor_mensualidad", dto.valorMensualidad, previa.valorMensualidad(), cambios),
                elegir("minutos_reserva", dto.minutosReserva, previa.minutosReserva(), cambios),
                elegir("minutos_gracia", dto.minutosGracia, previa.minutosGracia(), cambios),
                elegir("radio_validacion_m", dto.radioValidacionM, previa.radioValidacionM(), cambios));
        if (cambios.isEmpty()) throw ErrorApi.datosInvalidos("No hay cambios");

        var ahora = Tiempo.parametro(Tiempo.ahora());
        db.sql("UPDATE tarifa SET vigente_hasta = :ahora WHERE vigente_hasta IS NULL")
                .param("ahora", ahora)
                .update();
        var idTarifa = db.sql("""
                        INSERT INTO tarifa (valor_fraccion, minutos_fraccion, valor_mensualidad,
                                            minutos_reserva, minutos_gracia, vigente_desde)
                        VALUES (:valor, :minutos, :mensualidad, :reserva, :gracia, :ahora)
                        RETURNING id_tarifa""")
                .param("valor", nueva.valorFraccion())
                .param("minutos", nueva.minutosFraccion())
                .param("mensualidad", nueva.valorMensualidad())
                .param("reserva", nueva.minutosReserva())
                .param("gracia", nueva.minutosGracia())
                .param("ahora", ahora)
                .query(UUID.class)
                .single();
        mapa.fijarRadio(nueva.radioValidacionM());
        auditoria.registrar(
                "CONFIGURACION_CAMBIADA", "TARIFA", idTarifa, Origen.ENCARGADO, encargado, String.join(", ", cambios));
        return nueva;
    }

    /** The value sent, noting the change; the previous one when it was left out. */
    private static <T> T elegir(String nombre, T enviado, T previo, List<String> cambios) {
        if (enviado == null) return previo;
        cambios.add(nombre + ": " + texto(previo) + " -> " + texto(enviado));
        return enviado;
    }

    private static String texto(Object valor) {
        return valor instanceof BigDecimal decimal
                ? decimal.stripTrailingZeros().toPlainString()
                : valor.toString();
    }
}
