import type { ReactNode } from 'react';
import type { Accion, EstanciaDentro } from '../api/tipos';
import { Etiqueta, type Tono } from '../comun/Piezas';
import { aDinero, aHora } from '../comun/formato';

/** Names of the actions stored by Parqueo (RNF-09). Unknown ones are shown as is. */
const ACCIONES: Record<string, string> = {
  LECTURA_PLACA_ENTRADA: 'Placa leída en la entrada',
  INGRESO_RECHAZADO: 'Ingreso rechazado',
  PLACA_RECHAZADA: '«Esta no es mi placa»',
  PLACA_CORREGIDA: 'Placa corregida',
  IDENTIFICADOR_PROVISIONAL: 'Identificador provisional asignado',
  QR_EMITIDO: 'QR emitido',
  SESION_QR_ABIERTA: 'QR escaneado',
  DESTINO_ELEGIDO: 'Destino elegido',
  ASIGNACION_DESDE_PANEL: 'Puesto asignado desde el panel',
  INGRESO_TALANQUERA: 'Ingreso por la talanquera',
  RESERVA_CANCELADA: 'Reserva cancelada',
  CONFIRMACION_OCUPACION: 'Ocupación confirmada por el conductor',
  CONFIRMACION_MANUAL: 'Puesto registrado por el encargado',
  OCUPACION_NO_CONFIRMADA: 'Ubicación no confirmada',
  NOVEDAD_REPORTADA: 'Novedad reportada',
  INCIDENCIA_EN_REVISION: 'Novedad en revisión',
  INCIDENCIA_RESUELTA: 'Novedad resuelta',
  PAGO_CONFIRMADO: 'Pago confirmado',
  SALIDA_AUTORIZADA: 'Salida autorizada',
  IMAGEN_SALIDA: 'Imagen captada en la salida',
  SALIDA_MANUAL: 'Salida autorizada manualmente',
  SALIDA_RECHAZADA: 'Salida rechazada',
  CONTINGENCIA: 'Registro de contingencia cargado',
  MENSUALIDAD_REGISTRADA: 'Mensualidad registrada',
  CONFIGURACION_CAMBIADA: 'Configuración cambiada',
};

const ORIGENES: Record<Accion['origen'], string> = {
  ENCARGADO: 'encargado',
  CONDUCTOR: 'conductor',
  SISTEMA: 'sistema',
  SIMULADO: 'simulado',
};

export const nombreAccion = (accion: string) =>
  ACCIONES[accion] ??
  accion.charAt(0) + accion.slice(1).toLowerCase().replaceAll('_', ' ');

export function Registro({ acciones }: { acciones: Accion[] | null }) {
  if (!acciones) return <p className="vacio-texto">Cargando…</p>;
  if (!acciones.length) {
    return <p className="vacio-texto">Aún no hay acciones registradas.</p>;
  }
  return (
    <ul className="registro">
      {acciones.map((a) => (
        <li key={a.id_registro}>
          <time dateTime={a.fecha_hora}>{aHora(a.fecha_hora)}</time>
          {a.codigo_estancia && <b>{a.codigo_estancia} · </b>}
          {nombreAccion(a.accion)}
          {a.detalle && ` (${a.detalle})`}
          <span className="menor"> · {ORIGENES[a.origen]}</span>
        </li>
      ))}
    </ul>
  );
}

export const Tarjeta = ({
  titulo,
  children,
  accion,
}: {
  titulo: string;
  children: ReactNode;
  accion?: ReactNode;
}) => (
  <section className="tarjeta pila">
    <div className="fila">
      <h2>{titulo}</h2>
      {accion}
    </div>
    {children}
  </section>
);

/** The monthly pass covers this stay right now. */
export const cubiertaPorMensualidad = (e: EstanciaDentro, ahora = Date.now()) =>
  e.es_mensual &&
  (!e.mensualidad_hasta || new Date(e.mensualidad_hasta).getTime() > ahora);

export const graciaVencida = (e: EstanciaDentro, ahora = Date.now()) =>
  e.estado === 'PAGADA' &&
  !!e.fecha_limite_salida &&
  new Date(e.fecha_limite_salida).getTime() < ahora;

/** The stay still has to be charged before leaving. */
export const debePagar = (e: EstanciaDentro, ahora = Date.now()) =>
  (e.estado === 'ACTIVA' && !cubiertaPorMensualidad(e, ahora)) ||
  graciaVencida(e, ahora);

export function EstadoPago({
  estancia: e,
  ahora,
}: {
  estancia: EstanciaDentro;
  ahora: number;
}) {
  let tono: Tono = 'rojo';
  let texto = 'Pago pendiente';
  if (cubiertaPorMensualidad(e, ahora) && e.estado === 'ACTIVA') {
    tono = 'azul';
    texto = 'Mensualidad vigente';
  } else if (graciaVencida(e, ahora)) {
    tono = 'ambar';
    texto = 'Gracia vencida';
  } else if (e.estado === 'PAGADA') {
    tono = 'verde';
    texto = `Pagada · ${aDinero(e.pagado)}`;
  } else if (e.pagado > 0) {
    texto = `Diferencia · pagado ${aDinero(e.pagado)}`;
  }
  return <Etiqueta tono={tono}>{texto}</Etiqueta>;
}

const OCUPACION: Record<EstanciaDentro['ocupacion'], [Tono, string]> = {
  PENDIENTE: ['ambar', 'Por confirmar'],
  CONFIRMADA: ['verde', 'Confirmado'],
  NO_CONFIRMADA: ['rojo', 'No confirmado'],
};

export const EstadoOcupacion = ({ estancia }: { estancia: EstanciaDentro }) => {
  const [tono, texto] = OCUPACION[estancia.ocupacion];
  return <Etiqueta tono={tono}>{texto}</Etiqueta>;
};

/** Plate plus the marks that change how the stay is handled. */
export const PlacaConMarcas = ({
  estancia: e,
}: {
  estancia: EstanciaDentro;
}) => (
  <>
    <b>{e.placa}</b>
    {e.es_provisional && e.descripcion && <small>{e.descripcion}</small>}
    {(e.es_mensual || e.es_contingencia) && (
      <span className="acciones">
        {e.es_mensual && <Etiqueta tono="azul">mensual</Etiqueta>}
        {e.es_contingencia && <Etiqueta tono="ambar">contingencia</Etiqueta>}
      </span>
    )}
  </>
);
