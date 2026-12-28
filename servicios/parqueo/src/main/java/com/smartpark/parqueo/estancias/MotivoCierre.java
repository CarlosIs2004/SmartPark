package com.smartpark.parqueo.estancias;

import com.smartpark.parqueo.comun.ErrorApi;

/** Why a stay ended. The driver app uses the name to pick its message screen (P-13). */
public enum MotivoCierre {
    PARQUEADERO_LLENO("Parqueadero lleno"),
    RESERVA_CANCELADA("Reserva cancelada"),
    REEMPLAZADA("Acceso no válido"),
    SALIDA_REGISTRADA("Estancia cerrada");

    private final String mensaje;

    MotivoCierre(String mensaje) {
        this.mensaje = mensaje;
    }

    public String mensaje() {
        return mensaje;
    }

    ErrorApi comoConflicto() {
        return ErrorApi.conflicto(name(), mensaje);
    }
}
