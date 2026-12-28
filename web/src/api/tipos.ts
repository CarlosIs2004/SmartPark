export type EstadoPuesto = 'DISPONIBLE' | 'EN_RESERVA' | 'OCUPADO';

export interface Zona {
  id_zona: string;
  nombre: string;
  es_destino: boolean;
  coord_x: number;
  coord_y: number;
}

export interface Puesto {
  id_puesto: string;
  codigo: string;
  zona: string;
  coord_x: number;
  coord_y: number;
  radio_validacion_m: number;
  estado: EstadoPuesto;
}

export interface Mapa {
  resumen: Record<EstadoPuesto, number>;
  zonas: Zona[];
  puestos: Puesto[];
}

export interface Estancia {
  id_estancia: string;
  codigo: string;
  estado:
    'EN_ESPERA' | 'SOLICITADA' | 'ACTIVA' | 'PAGADA' | 'CERRADA' | 'CANCELADA';
  ocupacion: 'PENDIENTE' | 'CONFIRMADA' | 'NO_CONFIRMADA';
  es_mensual: boolean;
  es_contingencia: boolean;
  motivo_cierre: string | null;
  placa: string | null;
  placa_leida: string;
  destino: string | null;
  puesto: Pick<Puesto, 'codigo' | 'coord_x' | 'coord_y' | 'estado'> | null;
  fecha_limite_confirmacion: string | null;
  fecha_hora_ingreso: string | null;
  fecha_limite_salida: string | null;
  fecha_hora_salida: string | null;
}

export interface EnEntrada {
  estancia: Estancia | null;
  qr: 'EMITIDA' | 'ABIERTA' | 'REVOCADA' | null;
}

export interface EnEspera {
  id_estancia: string;
  codigo: string;
  placa_leida: string;
  fecha_hora_solicitud: string;
}

/** Images of the cameras, JPEG in base64. */
export interface Imagenes {
  entrada: string | null;
  salida: string | null;
}

export interface EstanciaDentro {
  id_estancia: string;
  codigo: string;
  placa: string;
  es_provisional: boolean;
  descripcion: string | null;
  estado: 'ACTIVA' | 'PAGADA';
  ocupacion: Estancia['ocupacion'];
  puesto: string | null;
  fecha_hora_ingreso: string;
  pagado: number;
  fecha_limite_salida: string | null;
  es_mensual: boolean;
  es_contingencia: boolean;
  mensualidad_hasta: string | null;
}

export interface Liquidacion {
  minutos: number;
  fracciones: number;
  minutos_fraccion: number;
  valor_fraccion: number;
  total: number;
  pagado: number;
  pendiente: number;
  fecha_hora_corte: string;
}

export interface Evaluacion {
  puesto: string;
  puede_confirmar: boolean;
  motivo:
    | 'SIN_UBICACION'
    | 'PRECISION_INSUFICIENTE'
    | 'FUERA_DEL_RADIO'
    | 'EN_MOVIMIENTO'
    | null;
  distancia_m: number | null;
  segundos_quieto: number;
  segundos_requeridos: number;
}

export type TipoNovedad =
  | 'PUESTO_OCUPADO'
  | 'PUESTO_DANADO'
  | 'PUESTO_MAL_ASIGNADO'
  | 'UBICACION_NO_VALIDADA'
  | 'OTRO';

export interface Incidencia {
  id_incidencia: string;
  origen: 'SISTEMA' | 'CONDUCTOR';
  tipo:
    | TipoNovedad
    | 'OCUPACION_NO_CONFIRMADA'
    | 'PUESTO_NO_DISPONIBLE'
    | 'PLACA_YA_DENTRO';
  estado: 'PENDIENTE' | 'EN_REVISION' | 'RESUELTA';
  id_estancia: string;
  codigo_estancia: string;
  placa: string | null;
  puesto: string | null;
  observacion: string | null;
  solucion: string | null;
  fecha_reporte: string;
}

export type MetodoPago = 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA';

export interface Mensualidad {
  id_mensualidad: string;
  placa: string;
  username: string;
  valor: number;
  fecha_inicio: string;
  fecha_fin: string;
  vigente: boolean;
}

export interface Configuracion {
  valor_fraccion: number;
  minutos_fraccion: number;
  valor_mensualidad: number;
  minutos_reserva: number;
  minutos_gracia: number;
  radio_validacion_m: number;
}

export interface Accion {
  id_registro: string;
  accion: string;
  detalle: string | null;
  origen: 'ENCARGADO' | 'CONDUCTOR' | 'SISTEMA' | 'SIMULADO';
  codigo_estancia: string | null;
  fecha_hora: string;
}

export interface Perfil {
  id_usuario: string;
  username: string;
  roles: string[];
}

export interface Cuenta {
  id_usuario: string;
  username: string;
  correo_verificado: boolean;
  nombres: string;
  apellidos: string;
  identificacion: string;
  correo: string;
  telefono: string | null;
  estado: EstadoCuenta;
  roles: string[];
}
export type EstadoCuenta = 'PENDIENTE' | 'HABILITADA' | 'DESHABILITADA';
/** Change to an account, stored by Identidad (RNF-09). */
export interface CambioCuenta {
  id_registro: string;
  fecha_hora: string;
  accion: string;
  autor: string;
  cuenta: string;
}
