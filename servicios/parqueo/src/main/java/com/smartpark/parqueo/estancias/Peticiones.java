package com.smartpark.parqueo.estancias;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Bodies the routes of the stays receive. */
final class Peticiones {

    /** In base64 and with the rest of the body, it has to fit in the limit of 100 KB. */
    private static final int BYTES_IMAGEN = 67_000;

    private Peticiones() {}

    private static boolean esJpeg(byte[] imagen) {
        return imagen.length > 3
                && imagen.length <= BYTES_IMAGEN
                && imagen[0] == (byte) 0xFF
                && imagen[1] == (byte) 0xD8
                && imagen[2] == (byte) 0xFF;
    }

    /** An empty or unreadable text is a valid reading: the camera failed (RF-02). */
    record LecturaPlaca(@NotNull @Size(max = 20) String placa, byte[] imagen) {

        @AssertTrue(message = "la imagen debe ser JPEG y pesar como máximo 67 KB")
        boolean isImagenValida() {
            return imagen == null || esJpeg(imagen);
        }
    }

    /** Exit camera in front of a vehicle without a plate (RF-11). */
    record ImagenSalida(@NotNull UUID idEstancia, @NotNull byte[] imagen) {

        @AssertTrue(message = "la imagen debe ser JPEG y pesar como máximo 67 KB")
        boolean isImagenValida() {
            return imagen == null || esJpeg(imagen);
        }
    }

    record CorregirPlaca(@NotEmpty @Size(max = 20) String placa) {}

    record PlacaProvisional(@NotEmpty @Size(max = 150) String descripcion) {}

    record ElegirDestino(@NotNull UUID idZona) {}

    record Talanquera(@NotNull UUID idEstancia) {}

    /** One line of the paper sheet (RN-10). */
    record Contingencia(
            @NotEmpty @Size(max = 20) String placa,
            @NotEmpty @Size(max = 10) String codigoPuesto,
            @NotNull String fechaHoraIngreso) {

        @AssertTrue(message = "fecha_hora_ingreso debe ser una fecha ISO 8601")
        boolean isFechaValida() {
            return fechaHoraIngreso == null || ingreso() != null;
        }

        Instant ingreso() {
            return FechaIso.leer(fechaHoraIngreso);
        }
    }

    /** Spot marked on the map; the assigned one when missing (RF-18). */
    record ConfirmarOcupacion(@Size(max = 10) String codigoPuesto) {}

    record ConfirmarManual(@NotEmpty @Size(max = 10) String codigoPuesto) {}

    /** Metres from the top left corner of the plan, like GET /mapa. */
    record Lectura(
            @NotNull @DecimalMin("-9999") @DecimalMax("9999") BigDecimal x,
            @NotNull @DecimalMin("-9999") @DecimalMax("9999") BigDecimal y,
            @NotNull @Positive @DecimalMax("9999") BigDecimal precisionM,
            @Size(max = 10) String codigoPuesto) {}

    record Novedad(
            @NotNull @Pattern(
                            regexp = "PUESTO_OCUPADO|PUESTO_DANADO|PUESTO_MAL_ASIGNADO|UBICACION_NO_VALIDADA|OTRO",
                            message = "no es un tipo de novedad")
                    String tipo,
            @NotEmpty @Size(max = 300) String observacion,
            // Spot the driver sees on the screen. A repeated tap on «puesto ocupado» is
            // rejected instead of being applied to the new spot.
            @Size(max = 10) String codigoPuesto) {}

    record Resolucion(@NotEmpty @Size(max = 300) String solucion) {}

    record Pago(
            @NotNull @DecimalMin("0") @DecimalMax("99999999") @Digits(integer = 8, fraction = 2) BigDecimal monto,
            @NotNull @Pattern(regexp = MetodoPago.VALIDOS, message = "no es un método de pago") String metodo,
            @Size(max = 50) String referencia) {

        @AssertTrue(message = "falta la referencia del pago")
        boolean isReferenciaCompleta() {
            return MetodoPago.referenciaValida(metodo, referencia);
        }
    }

    /** The three checks RF-11 asks for when the vehicle has no plate. */
    record SalidaManual(
            @NotEmpty @Size(max = 200) String motivo,
            Boolean qrVerificado,
            Boolean imagenVerificada,
            Boolean descripcionVerificada) {

        boolean comprobado() {
            return Boolean.TRUE.equals(qrVerificado)
                    && Boolean.TRUE.equals(imagenVerificada)
                    && Boolean.TRUE.equals(descripcionVerificada);
        }
    }
}
