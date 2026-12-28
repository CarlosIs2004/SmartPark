package com.smartpark.parqueo.estancias;

/** How the money was received. It is collected outside the system. */
public final class MetodoPago {

    public static final String VALIDOS = "EFECTIVO|TARJETA|TRANSFERENCIA";

    private MetodoPago() {}

    /** Card and transfer need their reference (RF-10). */
    public static boolean referenciaValida(String metodo, String referencia) {
        return "EFECTIVO".equals(metodo) || (referencia != null && !referencia.isEmpty());
    }
}
