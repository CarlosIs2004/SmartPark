import { pedir } from './cliente';
import type {
  Accion,
  Configuracion,
  EnEntrada,
  EnEspera,
  Estancia,
  EstanciaDentro,
  Evaluacion,
  Imagenes,
  Incidencia,
  Liquidacion,
  Mapa,
  Mensualidad,
  MetodoPago,
  TipoNovedad,
} from './tipos';

const raiz = '/parqueo';

export const obtenerMapa = () => pedir<Mapa>(`${raiz}/mapa`);

/** Operations of the driver: the token of the QR decides which stay it is. */
export function apiConductor(token: string) {
  const ver = <T>(ruta: string) =>
    pedir<T>(`${raiz}/conductor${ruta}`, { token });
  const enviar = <T>(ruta: string, cuerpo: object = {}) =>
    pedir<T>(`${raiz}/conductor${ruta}`, { metodo: 'POST', token, cuerpo });
  return {
    abrirSesion: () => enviar<Estancia>('/sesion'),
    estancia: () => ver<Estancia>('/estancia'),
    elegirDestino: (id_zona: string) =>
      enviar<Estancia>('/destino', { id_zona }),
    placaIncorrecta: () => enviar<Estancia>('/placa-incorrecta'),
    ubicar: (
      lectura: { x: number; y: number; precision_m: number },
      codigo_puesto: string,
    ) => enviar<Evaluacion>('/ubicacion', { ...lectura, codigo_puesto }),
    confirmar: (codigo_puesto: string) =>
      enviar<Estancia>('/ocupacion', { codigo_puesto }),
    novedades: () => ver<Incidencia[]>('/novedades'),
    reportar: (
      tipo: TipoNovedad,
      observacion: string,
      codigo_puesto?: string,
    ) =>
      enviar<{ novedad: Incidencia; estancia: Estancia }>('/novedades', {
        tipo,
        observacion,
        codigo_puesto,
      }),
  };
}

/** Operations of the attendant, with the session of Identidad. */
export function apiEncargado(token: string) {
  const ver = <T>(ruta: string) => pedir<T>(`${raiz}${ruta}`, { token });
  const enviar = <T>(
    ruta: string,
    cuerpo: object = {},
    metodo: 'POST' | 'PATCH' = 'POST',
  ) => pedir<T>(`${raiz}${ruta}`, { metodo, token, cuerpo });
  return {
    entradaActual: () => ver<EnEntrada>('/entrada/actual'),
    enEspera: () => ver<EnEspera[]>('/entrada/en-espera'),
    emitirQr: (id: string) => enviar<{ token: string }>(`/entrada/${id}/qr`),
    placaIncorrecta: (id: string) =>
      enviar<Estancia>(`/entrada/${id}/placa-incorrecta`),
    corregirPlaca: (id: string, placa: string) =>
      enviar<Estancia>(`/entrada/${id}/placa`, { placa }, 'PATCH'),
    asignarProvisional: (id: string, descripcion: string) =>
      enviar<Estancia>(`/entrada/${id}/provisional`, { descripcion }, 'PATCH'),
    asignarPuesto: (id: string, id_zona: string) =>
      enviar<Estancia>(`/entrada/${id}/destino`, { id_zona }),
    leerEntrada: (placa: string, imagen?: string) =>
      enviar<Estancia>('/simulacion/lectura-entrada', { placa, imagen }),
    talanquera: (id_estancia: string) =>
      enviar<Estancia>('/simulacion/talanquera-entrada', { id_estancia }),
    leerSalida: (placa: string, imagen?: string) =>
      enviar<Estancia>('/simulacion/lectura-salida', { placa, imagen }),
    captarSalida: (id_estancia: string, imagen: string) =>
      enviar<Estancia>('/simulacion/imagen-salida', { id_estancia, imagen }),
    imagenes: (id: string) =>
      ver<Imagenes>(`/encargado/estancias/${id}/imagenes`),
    estancias: () => ver<EstanciaDentro[]>('/encargado/estancias'),
    incidencias: () => ver<Incidencia[]>('/encargado/incidencias'),
    auditoria: () => ver<Accion[]>('/encargado/auditoria'),
    confirmarPuesto: (id: string, codigo_puesto: string) =>
      enviar<Estancia>(`/encargado/estancias/${id}/ocupacion`, {
        codigo_puesto,
      }),
    revisar: (id: string) =>
      enviar<Incidencia>(`/encargado/incidencias/${id}/revision`),
    resolver: (id: string, solucion: string) =>
      enviar<Incidencia>(`/encargado/incidencias/${id}/resolucion`, {
        solucion,
      }),
    liquidar: (id: string) =>
      enviar<Liquidacion>(`/encargado/estancias/${id}/liquidacion`),
    pagar: (
      id: string,
      cuerpo: { monto: number; metodo: MetodoPago; referencia?: string },
    ) => enviar<Estancia>(`/encargado/estancias/${id}/pagos`, cuerpo),
    salidaManual: (
      id: string,
      cuerpo: {
        motivo: string;
        qr_verificado?: boolean;
        imagen_verificada?: boolean;
        descripcion_verificada?: boolean;
      },
    ) => enviar<Estancia>(`/encargado/estancias/${id}/salida`, cuerpo),
    contingencia: (cuerpo: {
      placa: string;
      codigo_puesto: string;
      fecha_hora_ingreso: string;
    }) => enviar<Estancia>('/encargado/contingencia', cuerpo),
    mensualidades: () => ver<Mensualidad[]>('/mensualidades'),
    registrarMensualidad: (cuerpo: {
      username: string;
      placa: string;
      metodo: MetodoPago;
      referencia?: string;
    }) => enviar<Mensualidad>('/mensualidades', cuerpo),
    configuracion: () => ver<Configuracion>('/configuracion'),
    configurar: (cambios: Partial<Configuracion>) =>
      enviar<Configuracion>('/configuracion', cambios, 'PATCH'),
  };
}

export type ApiEncargado = ReturnType<typeof apiEncargado>;
export type ApiConductor = ReturnType<typeof apiConductor>;

export const misMensualidades = (token: string) =>
  pedir<Mensualidad[]>(`${raiz}/cuenta/mensualidades`, { token });
