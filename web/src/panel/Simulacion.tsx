import { useState } from 'react';
import { Link } from 'react-router';
import { Foto } from '../camara/Foto';
import { LectorCamara } from '../camara/LectorCamara';
import { Campo } from '../comun/Piezas';
import {
  useAccionEncargado,
  useDelEncargado,
  useEncargado,
} from '../comun/SesionEncargado';
import { useDatosPanel } from './Panel';
import { Registro, Tarjeta } from './piezas';

/** RF-20: events that replace the cameras and the gate (RE-08). */
export function Simulacion() {
  const { api } = useEncargado();
  const { estancias, recargar } = useDatosPanel();
  const { datos: acciones, recargar: recargarRegistro } = useDelEncargado(
    api.auditoria,
    4000,
  );
  const { datos: entrada, recargar: recargarEntrada } = useDelEncargado(
    api.entradaActual,
    2000,
  );
  const { ejecutar, ocupado } = useAccionEncargado();
  const [placaEntrada, setPlacaEntrada] = useState('PCQ-5521');
  const [placaSalida, setPlacaSalida] = useState('');
  const [imagenEntrada, setImagenEntrada] = useState<string>();
  const [imagenSalida, setImagenSalida] = useState<string>();
  const [leyendo, setLeyendo] = useState(false);

  const hacer = (accion: () => Promise<unknown>, exito: string) =>
    ejecutar(async () => {
      await accion();
      await Promise.all([recargar(), recargarRegistro(), recargarEntrada()]);
    }, exito);

  // The image goes with one reading. It never waits for the next vehicle, not even
  // when the reading is rejected.
  const leerEntrada = async (placa: string, exito: string) => {
    await hacer(() => api.leerEntrada(placa, imagenEntrada), exito);
    setImagenEntrada(undefined);
  };
  const leerSalida = async () => {
    await hacer(
      () => api.leerSalida(placaSalida.trim().toUpperCase(), imagenSalida),
      'Salida autorizada. La talanquera se abre.',
    );
    setImagenSalida(undefined);
  };

  const enEntrada = entrada?.estancia;
  const puedeIngresar =
    enEntrada?.estado === 'SOLICITADA' &&
    !!enEntrada.puesto &&
    !enEntrada.fecha_hora_ingreso;

  return (
    <>
      <h1>Simulación de eventos</h1>
      <div className="rejilla">
        <div>
          <Tarjeta titulo="Cámara de entrada">
            <p className="menor">
              Estos eventos reemplazan la cámara y la talanquera. Cada uno queda
              en el registro con la marca «simulado».{' '}
              <Link to="/entrada" target="_blank">
                Abra la pantalla de la entrada
              </Link>{' '}
              para ver el resultado.
            </p>
            <LectorCamara
              etiqueta="cámara de entrada"
              onLeyendo={setLeyendo}
              onImagen={(imagen, placa) => {
                setImagenEntrada(imagen);
                setPlacaEntrada(placa ?? '');
              }}
            />
            {imagenEntrada && (
              <ImagenLista
                imagen={imagenEntrada}
                alQuitar={() => setImagenEntrada(undefined)}
              />
            )}
            <form
              className="formulario"
              onSubmit={(e) => {
                e.preventDefault();
                void leerEntrada(
                  placaEntrada.trim().toUpperCase(),
                  'Placa leída. Revise la pantalla de la entrada.',
                );
              }}
            >
              <Campo etiqueta="Placa a leer en la entrada">
                {(i) => (
                  <input
                    id={i}
                    value={placaEntrada}
                    onChange={(e) => setPlacaEntrada(e.target.value)}
                    maxLength={20}
                  />
                )}
              </Campo>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button className="boton sim" disabled={ocupado || leyendo}>
                  Leer placa en la entrada
                </button>
              </div>
            </form>
            <button
              type="button"
              className="boton sim"
              disabled={ocupado || leyendo}
              onClick={() =>
                leerEntrada(
                  'D?M-12?4',
                  'Lectura fallida registrada. Corríjala en «Placas».',
                )
              }
            >
              Simular lectura fallida (placa sucia)
            </button>
            <button
              type="button"
              className="boton sim"
              disabled={ocupado || !puedeIngresar}
              onClick={() =>
                hacer(
                  () => api.talanquera(enEntrada!.id_estancia),
                  'Talanquera levantada.',
                )
              }
            >
              Levantar la talanquera de entrada
              {puedeIngresar &&
                ` (${enEntrada!.placa} → ${enEntrada!.puesto!.codigo})`}
            </button>
            {!puedeIngresar && (
              <p className="menor">
                La talanquera se levanta cuando el vehículo de la entrada ya
                tiene un puesto asignado.
              </p>
            )}
          </Tarjeta>
          <Tarjeta titulo="Cámara de salida">
            <LectorCamara
              etiqueta="cámara de salida"
              onLeyendo={setLeyendo}
              onImagen={(imagen, placa) => {
                setImagenSalida(imagen);
                setPlacaSalida(placa ?? '');
              }}
            />
            {imagenSalida && (
              <ImagenLista
                imagen={imagenSalida}
                alQuitar={() => setImagenSalida(undefined)}
              />
            )}
            <form
              className="formulario"
              onSubmit={(e) => {
                e.preventDefault();
                void leerSalida();
              }}
            >
              <Campo etiqueta="Placa leída en la salida">
                {(i) => (
                  <input
                    id={i}
                    list="placas-dentro"
                    value={placaSalida}
                    onChange={(e) => setPlacaSalida(e.target.value)}
                    maxLength={20}
                    required
                  />
                )}
              </Campo>
              <datalist id="placas-dentro">
                {estancias?.map((e) => (
                  <option key={e.id_estancia} value={e.placa} />
                ))}
              </datalist>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button className="boton sim" disabled={ocupado || leyendo}>
                  Leer placa en la salida
                </button>
              </div>
            </form>
            <p className="menor">
              Si falta el pago, venció el tiempo para salir o hay una novedad
              abierta, la talanquera no se abre y aquí se indica el motivo.
            </p>
          </Tarjeta>
        </div>
        <div>
          <Tarjeta titulo="Registro de acciones">
            <Registro acciones={acciones} />
          </Tarjeta>
        </div>
      </div>
    </>
  );
}

function ImagenLista({
  imagen,
  alQuitar,
}: {
  imagen: string;
  alQuitar: () => void;
}) {
  return (
    <div className="imagen-lista">
      <Foto imagen={imagen} texto="Imagen por enviar" />
      <p className="menor">
        Esta imagen se enviará con la próxima lectura.{' '}
        <button type="button" className="enlace" onClick={alQuitar}>
          Quitar imagen
        </button>
      </p>
    </div>
  );
}
