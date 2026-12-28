import type { Incidencia, TipoNovedad } from '../api/tipos';

export const NOVEDADES: Record<TipoNovedad, string> = {
  PUESTO_OCUPADO: 'Puesto ocupado por otro vehículo',
  PUESTO_DANADO: 'Puesto obstruido o dañado',
  PUESTO_MAL_ASIGNADO: 'Puesto mal asignado',
  UBICACION_NO_VALIDADA: 'No se pudo validar la ubicación',
  OTRO: 'Otro',
};

export const INCIDENCIAS: Record<Incidencia['tipo'], string> = {
  ...NOVEDADES,
  OCUPACION_NO_CONFIRMADA: 'Ubicación no confirmada',
  PUESTO_NO_DISPONIBLE: 'Intentó confirmar un puesto que no está disponible',
  PLACA_YA_DENTRO: 'La placa ya está dentro y se leyó otra vez en la entrada',
};

export const ESTADOS_INCIDENCIA: Record<Incidencia['estado'], string> = {
  PENDIENTE: 'Pendiente',
  EN_REVISION: 'En revisión',
  RESUELTA: 'Resuelta',
};
