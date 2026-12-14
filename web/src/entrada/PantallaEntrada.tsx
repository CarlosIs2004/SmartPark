import { useEffect, useRef, useState } from 'react';
import { obtenerMapa } from '../api/parqueo';
import type { EnEntrada, Estancia } from '../api/tipos';
import { Barra, Nota, type Tono } from '../comun/Piezas';
import {
  useAccionEncargado,
  useDelEncargado,
  useEncargado,
} from '../comun/SesionEncargado';
import { useConsulta } from '../comun/hooks';
import { Qr } from './Qr';

/** P-12: the screen next to the gate. It needs an attendant session (RNF-03). */
export function PantallaEntrada() {
  const { api } = useEncargado();
  const { datos, error, recargar } = useDelEncargado(api.entradaActual, 1500);
  const { datos: mapa } = useConsulta(obtenerMapa);
  const estancia = datos?.estancia ?? null;
  const enlace = useEnlaceQr(datos, recargar);

  return (
    <div className="pagina">
      <Barra titulo="Entrada">
        <span className="pastilla">
          Puestos disponibles: {mapa?.resumen.DISPONIBLE ?? '—'}
        </span>
      </Barra>
      <main className="entrada">
        <section>
          <h1>Bienvenido a SmartPark</h1>
          <Camara placa={estancia?.placa_leida} />
          {error && <Nota tono="rojo">{error.message}</Nota>}
          <Estado
            estancia={estancia}
            qr={datos?.qr ?? null}
            alCambiar={recargar}
          />
        </section>
        <section className="tarjeta qr-tarjeta">
          <h2>Escanee el código QR con su celular</h2>
          {enlace ? (
            <>
              <Qr texto={enlace} />
              <p className="menor">
                Solicitud {estancia?.codigo}. El código no lleva su placa.
              </p>
            </>
          ) : (
            <div className="qr vacio">{textoSinQr(datos)}</div>
          )}
        </section>
      </main>
    </div>
  );
}

const Camara = ({ placa }: { placa?: string }) => (
  <div className="camara">
    <span>Cámara de entrada (lectura simulada)</span>
    <b className={placa ? '' : 'sin-lectura'}>{placa || '—'}</b>
  </div>
);

function Estado({
  estancia,
  qr,
  alCambiar,
}: {
  estancia: Estancia | null;
  qr: EnEntrada['qr'];
  alCambiar: () => Promise<void>;
}) {
  const { api } = useEncargado();
  const { ejecutar, ocupado } = useAccionEncargado();
  const nota = (tono: Tono, titulo: string, texto: string) => (
    <Nota tono={tono} titulo={titulo}>
      {texto}
    </Nota>
  );
  if (!estancia) {
    return nota(
      'gris',
      'Esperando el siguiente vehículo',
      'Acérquese a la cámara.',
    );
  }
  if (estancia.estado === 'EN_ESPERA') {
    return nota(
      'ambar',
      'Estamos verificando su placa, espere un momento.',
      'El encargado revisa la imagen. Mientras tanto no corre el tiempo de reserva.',
    );
  }
  if (estancia.motivo_cierre === 'PARQUEADERO_LLENO') {
    return nota(
      'rojo',
      'Parqueadero lleno',
      'No hay puestos disponibles en este momento.',
    );
  }
  if (estancia.estado === 'CANCELADA') {
    return nota(
      'ambar',
      'Reserva cancelada',
      'No ingresó dentro del tiempo de reserva.',
    );
  }
  return (
    <div className="tarjeta pila">
      <h2>Placa leída</h2>
      <div className="placa">{estancia.placa}</div>
      {estancia.puesto ? (
        <Nota tono="verde" titulo={`Puesto ${estancia.puesto.codigo}`}>
          Avance hasta la talanquera.
        </Nota>
      ) : qr === 'ABIERTA' ? (
        <Nota tono="azul" titulo="Siga las indicaciones en su celular">
          Elija su destino para recibir un puesto.
        </Nota>
      ) : (
        <>
          <p>Si es su placa, escanee el código QR. Si no lo es, avísenos.</p>
          <button
            className="boton secundario"
            disabled={ocupado}
            onClick={() =>
              ejecutar(async () => {
                await api.placaIncorrecta(estancia.id_estancia);
                await alCambiar();
              }, 'Avisamos al encargado.')
            }
          >
            Esta no es mi placa
          </button>
        </>
      )}
    </div>
  );
}

function textoSinQr(datos: EnEntrada | null) {
  if (datos?.estancia?.estado === 'EN_ESPERA') return 'Esperando la corrección';
  if (datos?.qr === 'ABIERTA') return 'Código escaneado';
  if (datos?.estancia?.estado === 'CANCELADA') return 'Solicitud cerrada';
  return 'Esperando un vehículo';
}

/**
 * The service stores only a digest of the token, so this screen asks for a new
 * one per request and plate. A new token replaces the one not scanned yet; the
 * reference keeps React from asking twice for the same request.
 */
function useEnlaceQr(datos: EnEntrada | null, recargar: () => Promise<void>) {
  const { api } = useEncargado();
  const { ejecutar } = useAccionEncargado();
  const [emitido, setEmitido] = useState({ clave: '', token: '' });
  const pedido = useRef('');
  const e = datos?.estancia;
  const muestra =
    e?.estado === 'SOLICITADA' && !e.puesto && datos?.qr !== 'ABIERTA';
  const clave = muestra ? `${e.id_estancia} ${e.placa}` : '';

  useEffect(() => {
    if (!clave || pedido.current === clave) return;
    pedido.current = clave;
    void ejecutar(async () => {
      const { token } = await api.emitirQr(clave.split(' ')[0]);
      setEmitido({ clave, token });
    }).then((listo) => {
      if (listo) return;
      pedido.current = ''; // asked again on the next refresh
      void recargar();
    });
    // Runs again on every refresh while the request has no token.
  }, [clave, datos, api, recargar]);

  return clave && emitido.clave === clave
    ? `${location.origin}/c#${emitido.token}`
    : null;
}
