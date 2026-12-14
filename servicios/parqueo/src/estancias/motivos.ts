import { MotivoCierre } from './entities/estancia.entity';

const MENSAJES: Record<MotivoCierre, string> = {
  PARQUEADERO_LLENO: 'Parqueadero lleno',
  RESERVA_CANCELADA: 'Reserva cancelada',
  REEMPLAZADA: 'Acceso no válido',
  SALIDA_REGISTRADA: 'Estancia cerrada',
};

/** Error body the driver app uses to pick its message screen (P-13). */
export const avisoDeCierre = (codigo: MotivoCierre) => ({
  codigo,
  message: MENSAJES[codigo],
});
