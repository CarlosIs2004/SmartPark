package com.smartpark.parqueo.configuracion;

import com.smartpark.parqueo.acceso.Encargado;
import com.smartpark.parqueo.acceso.SoloEncargado;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/configuracion")
@SoloEncargado
class ConfiguracionController {

    private final ConfiguracionService configuracion;

    ConfiguracionController(ConfiguracionService configuracion) {
        this.configuracion = configuracion;
    }

    @GetMapping
    ConfiguracionService.Valores ver() {
        return configuracion.ver();
    }

    @PatchMapping
    ConfiguracionService.Valores cambiar(
            @Valid @RequestBody ConfiguracionDto dto, @RequestAttribute Encargado encargado) {
        return configuracion.cambiar(dto, encargado);
    }
}
