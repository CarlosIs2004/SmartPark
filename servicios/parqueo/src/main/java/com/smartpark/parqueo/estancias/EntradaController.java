package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.acceso.SoloEncargado;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Entrance screen (P-12) and plate correction (P-04), run by the attendant. */
@RestController
@RequestMapping("/entrada")
@SoloEncargado
class EntradaController {

    private final EntradaService entrada;
    private final ReservasService reservas;

    EntradaController(EntradaService entrada, ReservasService reservas) {
        this.entrada = entrada;
        this.reservas = reservas;
    }

    @GetMapping("/actual")
    EntradaService.Actual actual() {
        return entrada.actual();
    }

    @GetMapping("/en-espera")
    List<EntradaService.EnEspera> enEspera() {
        return entrada.enEspera();
    }

    @PostMapping("/{id}/qr")
    @ResponseStatus(HttpStatus.CREATED)
    EntradaService.QrEmitido emitirQr(@PathVariable UUID id) {
        return entrada.emitirQr(id);
    }

    @PostMapping("/{id}/destino")
    VistaEstancia asignarPuesto(
            @PathVariable UUID id,
            @Valid @RequestBody Peticiones.ElegirDestino dto,
            @RequestAttribute Encargado encargado) {
        return reservas.elegirDestino(id, dto.idZona(), encargado);
    }

    @PostMapping("/{id}/placa-incorrecta")
    VistaEstancia rechazarPlaca(@PathVariable UUID id, @RequestAttribute Encargado encargado) {
        return entrada.rechazarPlaca(id, encargado);
    }

    @PatchMapping("/{id}/placa")
    VistaEstancia corregirPlaca(
            @PathVariable UUID id,
            @Valid @RequestBody Peticiones.CorregirPlaca dto,
            @RequestAttribute Encargado encargado) {
        return entrada.corregirPlaca(id, dto.placa(), encargado);
    }

    @PatchMapping("/{id}/provisional")
    VistaEstancia asignarProvisional(
            @PathVariable UUID id,
            @Valid @RequestBody Peticiones.PlacaProvisional dto,
            @RequestAttribute Encargado encargado) {
        return entrada.asignarProvisional(id, dto.descripcion(), encargado);
    }
}
