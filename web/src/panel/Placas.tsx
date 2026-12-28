import { useCallback, useState } from 'react';
import { ErrorApi } from '../api/cliente';
import type { EnEspera } from '../api/tipos';
import { Foto } from '../camara/Foto';
import { Campo, Nota } from '../comun/Piezas';
import {
  useAccionEncargado,
  useDelEncargado,
  useEncargado,
} from '../comun/SesionEncargado';
import { aHora } from '../comun/formato';
import { useDatosPanel } from './Panel';
import { Tarjeta } from './piezas';

export const PLACA = /^[A-Z]{3}[- ]?\d{3,4}$/;
const normalizar = (texto: string) => texto.trim().toUpperCase();

/** P-04: requests waiting for the plate, vehicles without plate, contingency. */
export function Placas() {
  const { enEspera } = useDatosPanel();
  const [elegida, setElegida] = useState<string | null>(null);
  const solicitud =
    enEspera?.find((s) => s.id_estancia === elegida) ?? enEspera?.[0] ?? null;

  return (
    <>
      <h1>Registro y corrección de placas</h1>
      <div className="rejilla">
        <div>
          <Tarjeta titulo="Imagen captada por la cámara de entrada">
            {solicitud ? (
              <ImagenDeEntrada
                key={solicitud.id_estancia}
                solicitud={solicitud}
              />
            ) : (
              <div className="camara" style={{ height: 240 }}>
                <span>● Sin correcciones pendientes</span>
                <b className="sin-lectura">—</b>
              </div>
            )}
            <p className="menor">
              Primero lea la placa en la imagen; solo si no se distingue,
              acérquese a preguntar al conductor (RN-06).
            </p>
            {!!enEspera?.length && (
              <div className="desborde">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Solicitud</th>
                      <th>Lectura</th>
                      <th>Hora</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {enEspera.map((s) => (
                      <tr
                        key={s.id_estancia}
                        className={
                          s.id_estancia === solicitud?.id_estancia ? 'sel' : ''
                        }
                      >
                        <td>{s.codigo}</td>
                        <td>{s.placa_leida || '—'}</td>
                        <td>{aHora(s.fecha_hora_solicitud)}</td>
                        <td>
                          <button
                            type="button"
                            className="enlace"
                            onClick={() => setElegida(s.id_estancia)}
                          >
                            Atender
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
          <Contingencia />
        </div>
        <div>
          {solicitud ? (
            <Correccion
              key={solicitud.id_estancia}
              id={solicitud.id_estancia}
              codigo={solicitud.codigo}
            />
          ) : (
            <Tarjeta titulo="Corregir la placa (RF-02)">
              <p className="vacio-texto">
                No hay solicitudes esperando una corrección.
              </p>
            </Tarjeta>
          )}
        </div>
      </div>
    </>
  );
}

/** RF-02: the attendant reads the plate in the image of the entrance camera. */
function ImagenDeEntrada({ solicitud }: { solicitud: EnEspera }) {
  const { api } = useEncargado();
  const id = solicitud.id_estancia;
  const { datos } = useDelEncargado(
    useCallback(() => api.imagenes(id), [api, id]),
    60_000,
  );
  if (datos?.entrada) {
    return (
      <>
        <Foto
          imagen={datos.entrada}
          texto={`Imagen de entrada de la solicitud ${solicitud.codigo}`}
        />
        <p>
          La cámara leyó: <b>{solicitud.placa_leida || 'nada'}</b>
        </p>
      </>
    );
  }
  return (
    <>
      <div className="camara" style={{ height: 240 }}>
        <span className="alerta">
          ● Lectura dudosa o rechazada por el conductor
        </span>
        <b className={solicitud.placa_leida ? '' : 'sin-lectura'}>
          {solicitud.placa_leida || '—'}
        </b>
      </div>
      {datos && (
        <p className="menor">Esta lectura llegó sin imagen de la cámara.</p>
      )}
    </>
  );
}

function Correccion({ id, codigo }: { id: string; codigo: string }) {
  const { api } = useEncargado();
  const { recargar } = useDatosPanel();
  const { ejecutar, ocupado } = useAccionEncargado();
  const [placa, setPlaca] = useState('');
  const [marca, setMarca] = useState('');
  const [color, setColor] = useState('');
  const [modelo, setModelo] = useState('');
  const valida = PLACA.test(normalizar(placa));
  const descripcion = [marca, modelo, color].map((t) => t.trim()).join(' ');

  return (
    <>
      <form
        className="tarjeta pila"
        onSubmit={(e) => {
          e.preventDefault();
          void ejecutar(async () => {
            await api.corregirPlaca(id, normalizar(placa));
            await recargar();
          }, 'Placa guardada. La pantalla de la entrada muestra el QR.');
        }}
      >
        <h2>Corregir la placa (RF-02)</h2>
        <p className="menor">Solicitud {codigo}</p>
        <Campo etiqueta="Placa correcta">
          {(i) => (
            <input
              id={i}
              value={placa}
              onChange={(e) => setPlaca(e.target.value)}
              placeholder="ABC-1234"
              autoCapitalize="characters"
              autoComplete="off"
              required
            />
          )}
        </Campo>
        {placa && !valida && (
          <p className="menor">
            Formato esperado: tres letras y 3 o 4 números.
          </p>
        )}
        <button className="boton primario" disabled={ocupado || !valida}>
          Guardar placa y mostrar el QR
        </button>
      </form>
      <form
        className="tarjeta pila"
        onSubmit={(e) => {
          e.preventDefault();
          void ejecutar(async () => {
            await api.asignarProvisional(id, descripcion);
            await recargar();
          }, 'Identificador provisional asignado.');
        }}
      >
        <h2>Vehículo sin placa</h2>
        <div className="formulario">
          <Campo etiqueta="Marca">
            {(i) => (
              <input
                id={i}
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
                required
              />
            )}
          </Campo>
          <Campo etiqueta="Color">
            {(i) => (
              <input
                id={i}
                value={color}
                onChange={(e) => setColor(e.target.value)}
                required
              />
            )}
          </Campo>
          <div className="completo">
            <Campo etiqueta="Modelo">
              {(i) => (
                <input
                  id={i}
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  required
                />
              )}
            </Campo>
          </div>
        </div>
        <button className="boton secundario" disabled={ocupado}>
          Asignar identificador provisional
        </button>
        <p className="menor">
          La imagen de la cámara queda vinculada a la estancia y la salida se
          valida de forma manual (RF-11).
        </p>
      </form>
    </>
  );
}

/** RN-10: records written on paper while the system was down. */
function Contingencia() {
  const { api } = useEncargado();
  const { mapa, recargar } = useDatosPanel();
  const { ejecutar, ocupado } = useAccionEncargado();
  const libres =
    mapa?.puestos
      .filter((p) => p.estado === 'DISPONIBLE')
      .map((p) => p.codigo) ?? [];
  const [placa, setPlaca] = useState('');
  const [puesto, setPuesto] = useState('');
  const [hora, setHora] = useState('');
  const elegido = libres.includes(puesto) ? puesto : (libres[0] ?? '');

  const enviar = async (formulario: HTMLFormElement) => {
    const [h, m] = hora.split(':').map(Number);
    const ingreso = new Date();
    ingreso.setHours(h, m, 0, 0);
    const listo = await ejecutar(
      async () => {
        if (ingreso.getTime() > Date.now()) {
          throw new ErrorApi(400, 'La hora anotada no puede ser futura.');
        }
        await api.contingencia({
          placa: normalizar(placa),
          codigo_puesto: elegido,
          fecha_hora_ingreso: ingreso.toISOString(),
        });
        await recargar();
      },
      `Registro de ${normalizar(placa)} cargado con la marca «contingencia».`,
    );
    if (listo) {
      formulario.reset();
      setPlaca('');
      setHora('');
    }
  };

  return (
    <form
      className="tarjeta pila"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar(e.currentTarget);
      }}
    >
      <h2>Cargar la planilla de contingencia</h2>
      <p className="menor">
        RN-10 · Si el sistema estuvo sin conexión, cargue aquí la placa, el
        puesto y la hora anotados en papel. El cobro corre desde esa hora.
      </p>
      <div className="formulario tres">
        <Campo etiqueta="Placa">
          {(i) => (
            <input
              id={i}
              value={placa}
              onChange={(e) => setPlaca(e.target.value)}
              placeholder="ABC-1234"
              required
            />
          )}
        </Campo>
        <Campo etiqueta="Puesto">
          {(i) => (
            <select
              id={i}
              value={elegido}
              onChange={(e) => setPuesto(e.target.value)}
              required
            >
              {libres.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
        </Campo>
        <Campo etiqueta="Hora anotada (hoy)">
          {(i) => (
            <input
              id={i}
              type="time"
              value={hora}
              onChange={(e) => setHora(e.target.value)}
              required
            />
          )}
        </Campo>
        <button
          className="boton secundario pequeno"
          disabled={ocupado || !PLACA.test(normalizar(placa)) || !elegido}
        >
          Cargar
        </button>
      </div>
      {!libres.length && mapa && (
        <Nota tono="ambar">No hay puestos disponibles para registrar.</Nota>
      )}
    </form>
  );
}
