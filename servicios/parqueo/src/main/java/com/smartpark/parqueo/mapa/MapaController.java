package com.smartpark.parqueo.mapa;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class MapaController {

    private final MapaService mapa;

    MapaController(MapaService mapa) {
        this.mapa = mapa;
    }

    @GetMapping("/mapa")
    MapaService.Mapa obtener() {
        return mapa.obtener();
    }
}
