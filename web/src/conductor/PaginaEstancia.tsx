import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { ErrorApi } from '../api/cliente';
import { apiConductor, obtenerMapa, type ApiConductor } from '../api/parqueo';
import type { Estancia, Mapa } from '../api/tipos';
import { Nota } from '../comun/Piezas';
import { cuentaRegresiva } from '../comun/formato';
import { useAccion, useAhora, useConsulta } from '../comun/hooks';
import { ENTRADA, rutaHasta } from '../mapa/geometria';
import { Plano } from '../mapa/Plano';
import { acceso } from './acceso';
import { Confirmacion } from './Confirmacion';
import { Estacionado } from './Estacionado';
import { Mensaje, Movil } from './Movil';
import { Novedades } from './Novedades';

export interface PropsEstancia {
  api: ApiConductor;
  estancia: Estancia;
  mapa: Mapa;
  alCambiar: () => Promise<void>;
}

export function PaginaEstancia() {
  const [token] = useState(acceso.leer);
  if (!token) return <SinAcceso />;
  return <ConAcceso token={token} />;
}

/** Drivers only get here through the entrance QR. */
export const SinAcceso = () => (
  <Mensaje tono="gris" titulo="Escanee el código de la entrada">
    Para ingresar, escanee con la cámara de su celular el código QR que aparece
    en la pantalla de la entrada.
  </Mensaje>
);

/** RF-19: the monthly driver opens the account from the QR access. */
const AccesoMensual = () => (
  <section className="tarjeta pila">
    <h2>¿Es conductor mensual?</h2>
    <p className="menor">Inicie sesión para consultar su mensualidad.</p>
    <Link className="boton secundario" to="/cuenta">
      Ver mi mensualidad
    </Link>
  </section>
);

function ConAcceso({ token }: { token: string }) {
  const api = useMemo(() => apiConductor(token), [token]);
  const [cierre, setCierre] = useState<ErrorApi | null>(null);
  const {
    datos: estancia,
    error,
    recargar,
  } = useConsulta(api.estancia, 3000, (e) => e.estado === 401 && setCierre(e));
  const { datos: mapa, recargar: recargarMapa } = useConsulta(obtenerMapa);
  const alCambiar = async () => {
    await Promise.all([recargar(), recargarMapa()]);
  };

  if (cierre) return <Cierre codigo={cierre.codigo} />;
  if (!estancia || !mapa) {
    return (
      <Mensaje
        tono={error ? 'rojo' : 'gris'}
        titulo={error ? 'Sin conexión' : 'Cargando…'}
      >
        {error?.message}
      </Mensaje>
    );
  }
  return (
    <Vista
      {...{ api, estancia, mapa, alCambiar }}
      aviso={error && <Nota tono="rojo">{error.message}</Nota>}
    />
  );
}

function Vista({
  aviso,
  ...props
}: PropsEstancia & { aviso: React.ReactNode }) {
  const { estancia, mapa, api } = props;
  if (estancia.estado === 'EN_ESPERA') {
    return (
      <Mensaje tono="ambar" titulo="Estamos verificando su placa">
        Espere un momento; el encargado está revisando la imagen de la cámara.
      </Mensaje>
    );
  }
  if (estancia.estado === 'SOLICITADA' && !estancia.puesto) {
    return (
      <Movil>
        {aviso}
        <Destino {...props} />
        <AccesoMensual />
      </Movil>
    );
  }
  const dentro = estancia.estado !== 'SOLICITADA';
  return (
    <Movil estado={<EstadoBarra estancia={estancia} />}>
      {aviso}
      <section className="tarjeta puesto-asignado">
        <div>
          <span className="menor">
            Su puesto · {estancia.placa}
            {estancia.destino && ` · ${estancia.destino}`}
          </span>
          <strong>{estancia.puesto?.codigo ?? '—'}</strong>
        </div>
        {estancia.es_mensual && <span className="etiqueta azul">Mensual</span>}
      </section>
      {!dentro && (
        <>
          <Plano
            mapa={mapa}
            destino={estancia.destino}
            propio={estancia.puesto!.codigo}
            ruta={rutaHasta(ENTRADA, estancia.puesto!)}
            auto={ENTRADA}
          />
          <Nota tono="gris" titulo="Avance hasta la talanquera">
            Se levanta cuando el encargado registra su ingreso. Si no ingresa a
            tiempo, la reserva se cancela.
          </Nota>
        </>
      )}
      {dentro && estancia.ocupacion === 'PENDIENTE' && (
        <Confirmacion {...props} />
      )}
      {dentro && estancia.ocupacion === 'NO_CONFIRMADA' && (
        <>
          <Nota tono="ambar" titulo="Ubicación no confirmada">
            El encargado se acercará a registrar dónde está su vehículo.
          </Nota>
          <Plano mapa={mapa} destino={estancia.destino} />
        </>
      )}
      {dentro && estancia.ocupacion === 'CONFIRMADA' && estancia.puesto && (
        <Estacionado {...props} />
      )}
      {dentro && (
        <Novedades api={api} estancia={estancia} alCambiar={props.alCambiar} />
      )}
      <AccesoMensual />
    </Movil>
  );
}

function EstadoBarra({ estancia }: { estancia: Estancia }) {
  const ahora = useAhora();
  if (estancia.ocupacion === 'CONFIRMADA') {
    return <span className="pastilla verde">Estacionado</span>;
  }
  if (estancia.ocupacion === 'NO_CONFIRMADA') return null;
  const limite = estancia.fecha_limite_confirmacion;
  if (!limite) return <span className="pastilla ambar">En verificación</span>;
  return (
    <span className="pastilla ambar" role="timer">
      Reserva {cuentaRegresiva(limite, ahora) ?? '0:00'}
    </span>
  );
}

/** P-01 */
function Destino({ api, estancia, mapa, alCambiar }: PropsEstancia) {
  const { ejecutar, ocupado } = useAccion(() => void alCambiar());
  const elegir = (accion: () => Promise<unknown>) =>
    ejecutar(async () => {
      await accion();
      await alCambiar();
    });
  return (
    <>
      <h1>¿A qué bloque se dirige?</h1>
      <section className="tarjeta fila">
        <div>
          <span className="menor">Placa</span>
          <strong className="placa-texto">{estancia.placa}</strong>
        </div>
        <button
          className="enlace"
          disabled={ocupado}
          onClick={() => elegir(api.placaIncorrecta)}
        >
          Esta no es mi placa
        </button>
      </section>
      <div className="bloques">
        {mapa.zonas
          .filter((z) => z.es_destino)
          .map((z) => (
            <button
              key={z.id_zona}
              disabled={ocupado}
              onClick={() => elegir(() => api.elegirDestino(z.id_zona))}
            >
              {z.nombre}
            </button>
          ))}
      </div>
      <p className="menor">
        Le asignaremos el puesto disponible más cercano y tendrá unos minutos
        para llegar y confirmarlo. Hay {mapa.resumen.DISPONIBLE} puestos
        disponibles.
      </p>
      <p className="menor">
        Su acceso es temporal: solo muestra su estancia y termina al salir.
      </p>
    </>
  );
}

const CIERRES: Record<string, Parameters<typeof Mensaje>[0]> = {
  PARQUEADERO_LLENO: {
    tono: 'rojo',
    titulo: 'Parqueadero lleno',
    children: 'No hay puestos disponibles. La solicitud se cerró.',
  },
  RESERVA_CANCELADA: {
    tono: 'ambar',
    titulo: 'Reserva cancelada',
    children:
      'No ingresó dentro del tiempo de reserva y el puesto quedó disponible para otra persona.',
  },
  SALIDA_REGISTRADA: {
    tono: 'verde',
    titulo: 'Estancia cerrada',
    children: 'Su salida quedó registrada. ¡Buen viaje!',
  },
};

function Cierre({ codigo = '' }: { codigo?: string }) {
  // The access is over: a reload shows SinAcceso instead of this closure.
  useEffect(() => acceso.borrar(), []);
  const mensaje = CIERRES[codigo] ?? {
    tono: 'rojo',
    titulo: 'Acceso no válido',
    children: 'Este acceso ya no existe. Escanee el código de la entrada.',
  };
  return <Mensaje {...mensaje} />;
}
