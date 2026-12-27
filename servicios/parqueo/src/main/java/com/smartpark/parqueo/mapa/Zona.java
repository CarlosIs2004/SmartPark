package com.smartpark.parqueo.mapa;

import java.math.BigDecimal;
import java.util.UUID;

public record Zona(UUID idZona, String nombre, boolean esDestino, BigDecimal coordX, BigDecimal coordY) {}
