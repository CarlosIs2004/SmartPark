package com.smartpark.parqueo.mensualidades;

import com.smartpark.parqueo.acceso.Identidad;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/** Monthly driver. The account always comes from the token, never from the URL. */
@RestController
class CuentaController {

    private final Identidad identidad;
    private final MensualidadesService mensualidades;

    CuentaController(Identidad identidad, MensualidadesService mensualidades) {
        this.identidad = identidad;
        this.mensualidades = mensualidades;
    }

    @GetMapping("/cuenta/mensualidades")
    List<MensualidadesService.Mensualidad> propias(
            @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        return mensualidades.deUsuario(identidad.perfil(authorization).idUsuario());
    }
}
