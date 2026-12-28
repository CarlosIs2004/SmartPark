package com.smartpark.parqueo.mapa;

import java.math.BigDecimal;
import java.util.UUID;

public record Puesto(
        UUID idPuesto,
        String codigo,
        String zona,
        BigDecimal coordX,
        BigDecimal coordY,
        int radioValidacionM,
        EstadoPuesto estado) {

    Puesto con(MapasCliente.PuestoDelPlano plano) {
        return new Puesto(
                idPuesto, codigo, plano.zona(), plano.coordX(), plano.coordY(), radioValidacionM, estado);
    }
}
