package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.SoloConductor;
import com.smartpark.parqueo.acceso.TokenQr;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Driver app. The stay always comes from the QR session, never from the URL. */
@RestController
@RequestMapping("/conductor")
class ConductorController {

    private final EntradaService entrada;
    private final EstanciasService estancias;
    private final ReservasService reservas;
    private final OcupacionService ocupacion;
    private final NovedadesService novedades;

    ConductorController(
            EntradaService entrada,
            EstanciasService estancias,
            ReservasService reservas,
            OcupacionService ocupacion,
            NovedadesService novedades) {
        this.entrada = entrada;
        this.estancias = estancias;
        this.reservas = reservas;
        this.ocupacion = ocupacion;
        this.novedades = novedades;
    }

    /** The only route without a guard: it is the one that opens the session. */
    @PostMapping("/sesion")
    VistaEstancia abrirSesion(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        return entrada.abrirSesion(TokenQr.deCabecera(authorization));
    }

    @GetMapping("/estancia")
    @SoloConductor
    VistaEstancia ver(@RequestAttribute UUID idEstancia) {
        return estancias.ver(idEstancia);
    }

    @PostMapping("/destino")
    @SoloConductor
    VistaEstancia elegirDestino(
            @RequestAttribute UUID idEstancia, @Valid @RequestBody Peticiones.ElegirDestino dto) {
        return reservas.elegirDestino(idEstancia, dto.idZona(), null);
    }

    @PostMapping("/ubicacion")
    @SoloConductor
    OcupacionService.EstadoUbicacion ubicar(
            @RequestAttribute UUID idEstancia, @Valid @RequestBody Peticiones.Lectura dto) {
        var lectura = new Ubicacion.Lectura(dto.x(), dto.y(), dto.precisionM());
        return ocupacion.registrarUbicacion(idEstancia, lectura, dto.codigoPuesto());
    }

    @PostMapping("/ocupacion")
    @SoloConductor
    VistaEstancia confirmarOcupacion(
            @RequestAttribute UUID idEstancia, @Valid @RequestBody Peticiones.ConfirmarOcupacion dto) {
        return ocupacion.confirmar(idEstancia, dto.codigoPuesto());
    }

    @GetMapping("/novedades")
    @SoloConductor
    List<NovedadesService.Novedad> misNovedades(@RequestAttribute UUID idEstancia) {
        return novedades.deEstancia(idEstancia);
    }

    @PostMapping("/novedades")
    @ResponseStatus(HttpStatus.CREATED)
    @SoloConductor
    NovedadesService.Reportada reportar(
            @RequestAttribute UUID idEstancia, @Valid @RequestBody Peticiones.Novedad dto) {
        return novedades.reportar(idEstancia, dto);
    }

    @PostMapping("/placa-incorrecta")
    @SoloConductor
    VistaEstancia rechazarPlaca(@RequestAttribute UUID idEstancia) {
        return entrada.rechazarPlaca(idEstancia, null);
    }
}
