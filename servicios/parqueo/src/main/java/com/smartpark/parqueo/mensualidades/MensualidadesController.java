package com.smartpark.parqueo.mensualidades;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.acceso.SoloEncargado;
import jakarta.validation.Valid;
import java.util.List;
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

@RestController
@RequestMapping("/mensualidades")
@SoloEncargado
class MensualidadesController {

    private final MensualidadesService mensualidades;

    MensualidadesController(MensualidadesService mensualidades) {
        this.mensualidades = mensualidades;
    }

    @GetMapping
    List<MensualidadesService.Mensualidad> listar() {
        return mensualidades.listar();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    MensualidadesService.Mensualidad registrar(
            @Valid @RequestBody MensualidadDto dto,
            @RequestAttribute Encargado encargado,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        return mensualidades.registrar(dto, encargado, authorization);
    }
}
