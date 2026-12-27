package com.smartpark.parqueo.configuracion;

import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;

/**
 * Settings to change; the ones left out stay null. A setting cannot be emptied, so a
 * null in the JSON is rejected. It is not a record because Jackson cannot tell both
 * cases apart in a constructor.
 */
class ConfiguracionDto {

    @JsonSetter(nulls = Nulls.FAIL)
    @Min(0)
    @Max(9999)
    @Digits(integer = 4, fraction = 2)
    BigDecimal valorFraccion;

    @JsonSetter(nulls = Nulls.FAIL)
    @Min(1)
    @Max(1440)
    Integer minutosFraccion;

    @JsonSetter(nulls = Nulls.FAIL)
    @Min(0)
    @Max(9999)
    @Digits(integer = 4, fraction = 2)
    BigDecimal valorMensualidad;

    @JsonSetter(nulls = Nulls.FAIL)
    @Min(1)
    @Max(1440)
    Integer minutosReserva;

    @JsonSetter(nulls = Nulls.FAIL)
    @Min(0)
    @Max(1440)
    Integer minutosGracia;

    @JsonSetter(nulls = Nulls.FAIL)
    @Min(1)
    @Max(1000)
    Integer radioValidacionM;
}
