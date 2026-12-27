package com.smartpark.parqueo.mensualidades;

import com.smartpark.parqueo.estancias.MetodoPago;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

record MensualidadDto(
        // Account of the monthly driver in Identidad.
        @NotEmpty @Size(max = 50) String username,
        @NotEmpty @Size(max = 20) String placa,
        @NotNull @Pattern(regexp = MetodoPago.VALIDOS, message = "no es un método de pago") String metodo,
        @Size(max = 50) String referencia) {

    @AssertTrue(message = "falta la referencia del pago")
    boolean isReferenciaCompleta() {
        return MetodoPago.referenciaValida(metodo, referencia);
    }
}
