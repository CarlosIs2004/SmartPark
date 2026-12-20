import { UbicacionTemporal } from './entities/ubicacion-temporal.entity';

// RF-16. The radius is configured per spot; these two are fixed by the requirement.
export const SEGUNDOS_QUIETO = 60;
const METROS_QUIETO = 5;
// RN-12 asks to tolerate an intermittent signal. A longer gap proves nothing
// about where the driver was, so the minute starts again.
const SEGUNDOS_SIN_SENAL = 20;

export interface Lectura {
  x: number;
  y: number;
  precision_m: number;
}

interface PuestoUbicado {
  coord_x: number;
  coord_y: number;
  radio_validacion_m: number;
}

export type MotivoUbicacion =
  | 'SIN_UBICACION'
  | 'PRECISION_INSUFICIENTE'
  | 'FUERA_DEL_RADIO'
  | 'EN_MOVIMIENTO';

const segundosEntre = (desde: Date, hasta: Date) =>
  (hasta.getTime() - desde.getTime()) / 1000;

/** Next stored location after a reading: keeps the minute or restarts it. */
export function siguienteUbicacion(
  previa: UbicacionTemporal | null,
  lectura: Lectura,
  ahora: Date,
): Omit<UbicacionTemporal, 'id_estancia'> {
  const sigueQuieto =
    previa !== null &&
    segundosEntre(previa.ultima_lectura, ahora) <= SEGUNDOS_SIN_SENAL &&
    Math.hypot(
      lectura.x - previa.referencia_x,
      lectura.y - previa.referencia_y,
    ) <= METROS_QUIETO;
  return {
    referencia_x: sigueQuieto ? previa.referencia_x : lectura.x,
    referencia_y: sigueQuieto ? previa.referencia_y : lectura.y,
    estable_desde: sigueQuieto ? previa.estable_desde : ahora,
    ultima_x: lectura.x,
    ultima_y: lectura.y,
    precision_m: lectura.precision_m,
    ultima_lectura: ahora,
  };
}

/** Conditions 1 and 2 of RF-16 for one spot. `motivo` is null when both hold. */
export function evaluarUbicacion(
  ubicacion: Omit<UbicacionTemporal, 'id_estancia'> | null,
  puesto: PuestoUbicado,
  ahora: Date,
) {
  if (
    !ubicacion ||
    segundosEntre(ubicacion.ultima_lectura, ahora) > SEGUNDOS_SIN_SENAL
  ) {
    return {
      motivo: 'SIN_UBICACION' as MotivoUbicacion,
      distancia_m: null,
      segundos_quieto: 0,
    };
  }
  const distancia = Math.hypot(
    ubicacion.ultima_x - puesto.coord_x,
    ubicacion.ultima_y - puesto.coord_y,
  );
  const quieto = segundosEntre(ubicacion.estable_desde, ahora);

  let motivo: MotivoUbicacion | null = null;
  if (ubicacion.precision_m > puesto.radio_validacion_m) {
    motivo = 'PRECISION_INSUFICIENTE';
  } else if (distancia > puesto.radio_validacion_m) {
    motivo = 'FUERA_DEL_RADIO';
  } else if (quieto < SEGUNDOS_QUIETO) {
    motivo = 'EN_MOVIMIENTO';
  }
  return {
    motivo,
    distancia_m: Math.round(distancia * 100) / 100,
    segundos_quieto: Math.floor(quieto),
  };
}
