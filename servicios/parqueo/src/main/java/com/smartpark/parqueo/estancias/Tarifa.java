package com.smartpark.parqueo.estancias;

import java.math.BigDecimal;
import java.util.UUID;

/** Rates and time limits. The row without an end date is the one in force. */
public record Tarifa(
        UUID idTarifa,
        BigDecimal valorFraccion,
        int minutosFraccion,
        BigDecimal valorMensualidad,
        int minutosReserva,
        int minutosGracia) {}
