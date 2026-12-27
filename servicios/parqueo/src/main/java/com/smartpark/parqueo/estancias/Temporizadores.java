package com.smartpark.parqueo.estancias;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Time limits of the stays. Several copies of the service can run it at once. */
@Component
class Temporizadores {

    private static final Logger REGISTRO = LoggerFactory.getLogger(Temporizadores.class);

    private final ReservasService reservas;
    private final OcupacionService ocupacion;

    Temporizadores(ReservasService reservas, OcupacionService ocupacion) {
        this.reservas = reservas;
        this.ocupacion = ocupacion;
    }

    @Scheduled(fixedRateString = "${parqueo.temporizador-ms}", initialDelayString = "${parqueo.temporizador-ms}")
    void revisarVencimientos() {
        intentar("cancelar reservas vencidas", reservas::cancelarVencidas);
        intentar("liberar puestos sin confirmar", ocupacion::liberarNoConfirmadas);
    }

    /** One failing must not stop the other; both try again on the next run. */
    private static void intentar(String tarea, Runnable accion) {
        try {
            accion.run();
        } catch (RuntimeException error) {
            REGISTRO.error("No se pudo {}", tarea, error);
        }
    }
}
