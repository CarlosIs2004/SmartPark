import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { ErrorApi } from '../api/cliente';
import type { EstanciaDentro } from '../api/tipos';
import { Foto } from '../camara/Foto';
import { LectorCamara } from '../camara/LectorCamara';
import { Etiqueta } from '../comun/Piezas';
import {
  useAccionEncargado,
  useDelEncargado,
  useEncargado,
} from '../comun/SesionEncargado';
import { aHora, cuentaRegresiva } from '../comun/formato';
import { useAhora } from '../comun/hooks';
import { useDatosPanel } from './Panel';
import {
  cubiertaPorMensualidad,
  debePagar,
  EstadoPago,
  graciaVencida,
  PlacaConMarcas,
  Tarjeta,
} from './piezas';

/** P-06 */
export function Salidas() {
  const { estancias } = useDatosPanel();
  const ahora = useAhora();
  const [comparada, setComparada] = useState<string | null>(null);
  const aComparar = estancias?.find((e) => e.id_estancia === comparada);
  return (
    <>
      <h1>Validación y cierre de salida</h1>
      <Tarjeta titulo="Vehículos dentro">
        {!estancias?.length ? (
          <p className="vacio-texto">
            No hay vehículos dentro del parqueadero.
          </p>
        ) : (
          <div className="desborde">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Estancia</th>
                  <th>Placa</th>
                  <th>Puesto</th>
                  <th>Ingreso</th>
                  <th>Pago o mensualidad</th>
                  <th>Tiempo para salir</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {estancias.map((e) => (
                  <Fila
                    key={e.id_estancia}
                    estancia={e}
                    ahora={ahora}
                    alComparar={() => setComparada(e.id_estancia)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="menor">
          La salida se autoriza solo con el pago o la mensualidad confirmados y
          la placa leída en la salida (RF-11, RN-07). Si vence el tiempo para
          salir, se recalcula desde el ingreso (RN-08). Al autorizar se cierra
          la estancia, se revoca el acceso QR y el puesto vuelve a «Disponible»
          (RF-12).
        </p>
      </Tarjeta>
      {aComparar && (
        <Comparacion key={aComparar.id_estancia} estancia={aComparar} />
      )}
    </>
  );
}

/** RF-11: the image of the exit next to the one stored at the entrance. */
function Comparacion({ estancia: e }: { estancia: EstanciaDentro }) {
  const { api } = useEncargado();
  const id = e.id_estancia;
  const { datos, error, recargar } = useDelEncargado(
    useCallback(() => api.imagenes(id), [api, id]),
    60_000,
  );
  const { ejecutar } = useAccionEncargado();
  const captar = (imagen: string) =>
    ejecutar(async () => {
      await api.captarSalida(id, imagen);
      await recargar();
    }, 'Imagen de salida guardada. Compárela con la de ingreso.');

  return (
    <Tarjeta titulo={`Comparar imágenes de ${e.placa}`}>
      {e.descripcion && (
        <p>
          Descripción registrada: <b>{e.descripcion}</b>
        </p>
      )}
      <div className="fotos">
        <figure>
          <figcaption>Ingreso</figcaption>
          {datos?.entrada ? (
            <Foto
              imagen={datos.entrada}
              texto={`Imagen de ingreso de ${e.placa}`}
            />
          ) : (
            <p className="vacio-texto">
              {datos
                ? 'No hay imagen de ingreso. Compruebe el vehículo con la descripción.'
                : error
                  ? 'No se pudo cargar la imagen.'
                  : 'Cargando…'}
            </p>
          )}
        </figure>
        <figure>
          <figcaption>Salida</figcaption>
          {datos?.salida ? (
            <Foto
              imagen={datos.salida}
              texto={`Imagen de salida de ${e.placa}`}
            />
          ) : (
            <p className="vacio-texto">Aún no hay imagen de salida.</p>
          )}
        </figure>
      </div>
      <LectorCamara
        soloImagen
        etiqueta="cámara de salida"
        onImagen={(imagen) => void captar(imagen)}
      />
      <p className="menor">Las imágenes se borran cuando el vehículo sale.</p>
    </Tarjeta>
  );
}

function Fila({
  estancia: e,
  ahora,
  alComparar,
}: {
  estancia: EstanciaDentro;
  ahora: number;
  alComparar: () => void;
}) {
  const { api } = useEncargado();
  const { recargar } = useDatosPanel();
  const [manual, setManual] = useState(e.es_provisional);
  const [rechazo, setRechazo] = useState<string | null>(null);
  const { ejecutar, ocupado } = useAccionEncargado((error) => {
    if (error instanceof ErrorApi && error.codigo) setRechazo(error.codigo);
  });
  const vencida = graciaVencida(e, ahora);
  const pagoListo = !debePagar(e, ahora);

  const leer = () =>
    ejecutar(async () => {
      setRechazo(null);
      await api.leerSalida(e.placa);
      await recargar();
    }, `Salida de ${e.placa} autorizada. La talanquera se abre.`);

  return (
    <tr>
      <td className="nw">{e.codigo}</td>
      <td>
        <PlacaConMarcas estancia={e} />
      </td>
      <td>{e.puesto ?? '—'}</td>
      <td>{aHora(e.fecha_hora_ingreso)}</td>
      <td>
        <EstadoPago estancia={e} ahora={ahora} />
      </td>
      <td className="nw">
        {e.estado === 'PAGADA' && e.fecha_limite_salida ? (
          vencida ? (
            <Etiqueta tono="rojo">Vencido</Etiqueta>
          ) : (
            <span role="timer">
              {cuentaRegresiva(e.fecha_limite_salida, ahora)}
            </span>
          )
        ) : cubiertaPorMensualidad(e, ahora) ? (
          'Sin límite'
        ) : (
          '—'
        )}
      </td>
      <td style={{ minWidth: 240 }}>
        {vencida || !pagoListo ? (
          <Link className="enlace" to={`/panel/pagos?e=${e.id_estancia}`}>
            {vencida ? 'Recalcular cobro (RN-08)' : 'Cobrar primero'}
          </Link>
        ) : manual ? (
          <SalidaManual
            estancia={e}
            pagoListo={pagoListo}
            alComparar={alComparar}
            alCancelar={e.es_provisional ? undefined : () => setManual(false)}
          />
        ) : (
          <div className="pila" style={{ gap: 6 }}>
            <button
              type="button"
              className="boton primario pequeno"
              disabled={ocupado}
              onClick={leer}
            >
              Leer placa y autorizar salida
            </button>
            {rechazo === 'INCIDENCIA_PENDIENTE' && (
              <span className="menor">
                Hay una novedad abierta: autorice la salida manualmente.
              </span>
            )}
            <button
              type="button"
              className="enlace"
              onClick={() => setManual(true)}
            >
              Salida manual…
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}

const COMPROBACIONES = [
  ['qr_verificado', 'Estancia abierta con su QR en el celular'],
  ['imagen_verificada', 'Imagen de salida igual a la de ingreso'],
  ['descripcion_verificada', 'El vehículo coincide con la descripción'],
] as const;
type Comprobacion = (typeof COMPROBACIONES)[number][0];

/** RF-11: the attendant authorizes the exit with a reason. */
function SalidaManual({
  estancia: e,
  pagoListo,
  alComparar,
  alCancelar,
}: {
  estancia: EstanciaDentro;
  pagoListo: boolean;
  alComparar: () => void;
  alCancelar?: () => void;
}) {
  const { api } = useEncargado();
  const { recargar } = useDatosPanel();
  const { ejecutar, ocupado } = useAccionEncargado();
  const [motivo, setMotivo] = useState('');
  const [marcas, setMarcas] = useState<Record<Comprobacion, boolean>>({
    qr_verificado: false,
    imagen_verificada: false,
    descripcion_verificada: false,
  });
  const completas = !e.es_provisional || Object.values(marcas).every(Boolean);

  return (
    <form
      className="pila"
      style={{ gap: 6 }}
      onSubmit={(ev) => {
        ev.preventDefault();
        void ejecutar(async () => {
          await api.salidaManual(e.id_estancia, {
            motivo: motivo.trim(),
            ...(e.es_provisional && marcas),
          });
          await recargar();
        }, `Salida de ${e.placa} autorizada manualmente.`);
      }}
    >
      <b className="menor">Validación manual (RF-11)</b>
      <button type="button" className="enlace" onClick={alComparar}>
        Comparar imágenes de ingreso y salida
      </button>
      {e.es_provisional &&
        COMPROBACIONES.map(([clave, texto]) => (
          <label key={clave} className="casilla">
            <input
              type="checkbox"
              checked={marcas[clave]}
              onChange={(ev) =>
                setMarcas((m) => ({ ...m, [clave]: ev.target.checked }))
              }
            />
            {clave === 'descripcion_verificada' && e.descripcion
              ? `Vehículo = ${e.descripcion}`
              : texto}
          </label>
        ))}
      <div className="acciones">
        <input
          aria-label="Motivo de la salida manual"
          placeholder="Motivo"
          value={motivo}
          onChange={(ev) => setMotivo(ev.target.value)}
          maxLength={300}
          required
        />
      </div>
      <div className="acciones">
        <button
          className="boton primario pequeno"
          disabled={ocupado || !completas || !pagoListo || !motivo.trim()}
        >
          Autorizar salida
        </button>
        {alCancelar && (
          <button type="button" className="enlace" onClick={alCancelar}>
            Cancelar
          </button>
        )}
      </div>
      {!pagoListo && <span className="menor">Falta confirmar el pago.</span>}
    </form>
  );
}
