package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.acceso.SoloEncargado;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** RF-20: events that a real camera or gate would send. */
@RestController
@RequestMapping("/simulacion")
@SoloEncargado
class SimulacionController {

    private final EntradaService entrada;
    private final ReservasService reservas;
    private final SalidaService salida;

    SimulacionController(EntradaService entrada, ReservasService reservas, SalidaService salida) {
        this.entrada = entrada;
        this.reservas = reservas;
        this.salida = salida;
    }

    @PostMapping("/lectura-entrada")
    @ResponseStatus(HttpStatus.CREATED)
    VistaEstancia leerPlaca(
            @Valid @RequestBody Peticiones.LecturaPlaca dto, @RequestAttribute Encargado encargado) {
        return entrada.registrarLectura(dto.placa(), dto.imagen(), encargado);
    }

    @PostMapping("/talanquera-entrada")
    VistaEstancia levantarTalanquera(
            @Valid @RequestBody Peticiones.Talanquera dto, @RequestAttribute Encargado encargado) {
        return reservas.registrarIngreso(dto.idEstancia(), encargado);
    }

    @PostMapping("/lectura-salida")
    VistaEstancia leerPlacaSalida(
            @Valid @RequestBody Peticiones.LecturaPlaca dto, @RequestAttribute Encargado encargado) {
        return salida.registrarLectura(dto.placa(), dto.imagen(), encargado);
    }

    @PostMapping("/imagen-salida")
    VistaEstancia captarSalida(
            @Valid @RequestBody Peticiones.ImagenSalida dto, @RequestAttribute Encargado encargado) {
        return salida.registrarImagen(dto.idEstancia(), dto.imagen(), encargado);
    }
}
