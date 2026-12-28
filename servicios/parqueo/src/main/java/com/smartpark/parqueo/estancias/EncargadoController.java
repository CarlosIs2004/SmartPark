package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.acceso.SoloEncargado;
import com.smartpark.parqueo.auditoria.Auditoria;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Attendant panel: alerts, manual confirmation of spots, payment and exit. */
@RestController
@RequestMapping("/encargado")
@SoloEncargado
class EncargadoController {

    private final OcupacionService ocupacion;
    private final PagosService pagos;
    private final SalidaService salida;
    private final NovedadesService novedades;
    private final EntradaService entrada;
    private final Auditoria auditoria;

    EncargadoController(
            OcupacionService ocupacion,
            PagosService pagos,
            SalidaService salida,
            NovedadesService novedades,
            EntradaService entrada,
            Auditoria auditoria) {
        this.ocupacion = ocupacion;
        this.pagos = pagos;
        this.salida = salida;
        this.novedades = novedades;
        this.entrada = entrada;
        this.auditoria = auditoria;
    }

    @GetMapping("/auditoria")
    List<Auditoria.Accion> auditoria() {
        return auditoria.ultimas();
    }

    @GetMapping("/estancias")
    List<PagosService.Dentro> estanciasDentro() {
        return pagos.estanciasDentro();
    }

    @GetMapping("/estancias/{id}/imagenes")
    Imagenes.DeEstancia imagenes(@PathVariable UUID id) {
        return salida.imagenes(id);
    }

    @PostMapping("/contingencia")
    @ResponseStatus(HttpStatus.CREATED)
    VistaEstancia cargarContingencia(
            @Valid @RequestBody Peticiones.Contingencia dto, @RequestAttribute Encargado encargado) {
        return entrada.cargarContingencia(dto, encargado);
    }

    @PostMapping("/estancias/{id}/liquidacion")
    PagosService.Liquidacion liquidar(@PathVariable UUID id) {
        return pagos.liquidar(id);
    }

    @PostMapping("/estancias/{id}/pagos")
    VistaEstancia pagar(
            @PathVariable UUID id,
            @Valid @RequestBody Peticiones.Pago dto,
            @RequestAttribute Encargado encargado) {
        return pagos.confirmar(id, dto, encargado);
    }

    @PostMapping("/estancias/{id}/salida")
    VistaEstancia autorizarSalida(
            @PathVariable UUID id,
            @Valid @RequestBody Peticiones.SalidaManual dto,
            @RequestAttribute Encargado encargado) {
        return salida.autorizarManual(id, dto, encargado);
    }

    @PostMapping("/estancias/{id}/ocupacion")
    VistaEstancia confirmarManual(
            @PathVariable UUID id,
            @Valid @RequestBody Peticiones.ConfirmarManual dto,
            @RequestAttribute Encargado encargado) {
        return ocupacion.confirmarManual(id, dto.codigoPuesto(), encargado);
    }

    @GetMapping("/incidencias")
    List<NovedadesService.Novedad> incidencias() {
        return novedades.abiertas();
    }

    @PostMapping("/incidencias/{id}/revision")
    NovedadesService.Novedad revisar(@PathVariable UUID id, @RequestAttribute Encargado encargado) {
        return novedades.revisar(id, encargado);
    }

    @PostMapping("/incidencias/{id}/resolucion")
    NovedadesService.Novedad resolver(
            @PathVariable UUID id,
            @Valid @RequestBody Peticiones.Resolucion dto,
            @RequestAttribute Encargado encargado) {
        return novedades.resolver(id, dto.solucion(), encargado);
    }
}
