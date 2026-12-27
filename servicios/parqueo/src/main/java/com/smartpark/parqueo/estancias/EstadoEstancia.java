package com.smartpark.parqueo.estancias;

public enum EstadoEstancia {
    /** The attendant has to confirm the plate (RF-02). */
    EN_ESPERA,
    SOLICITADA,
    ACTIVA,
    PAGADA,
    CERRADA,
    CANCELADA
}
