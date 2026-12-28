import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { EstanciaDentro, Incidencia, Mapa } from '../api/tipos';
import { Etiqueta, Nota } from '../comun/Piezas';
import {
  useAccionEncargado,
  useDelEncargado,
  useEncargado,
} from '../comun/SesionEncargado';
import { aHora } from '../comun/formato';
import { useAhora } from '../comun/hooks';
import { ESTADOS_INCIDENCIA, INCIDENCIAS } from '../comun/textos';
import { Plano } from '../mapa/Plano';
import { useDatosPanel } from './Panel';
import {
  debePagar,
  EstadoOcupacion,
  EstadoPago,
  PlacaConMarcas,
  Registro,
  Tarjeta,
} from './piezas';

/** P-09 */
export function General() {
  const { mapa, estancias, incidencias } = useDatosPanel();
  const { api } = useEncargado();
  const { datos: acciones } = useDelEncargado(api.auditoria, 4000);
  const placas = useMemo(
    () =>
      new Map(
        (estancias ?? [])
          .filter((e) => e.puesto)
          .map((e) => [e.puesto!, e.placa]),
      ),
    [estancias],
  );
  const abiertas = incidencias?.length ?? 0;

  return (
    <>
      <h1>Panel general</h1>
      {mapa?.resumen.DISPONIBLE === 0 && (
        <Nota tono="rojo" titulo="Parqueadero lleno">
          No hay puestos disponibles. Las solicitudes nuevas se cierran en la
          entrada y la talanquera no se levanta (RF-06).
        </Nota>
      )}
      <div className="kpis">
        <div className="kpi verde">
          <span>Disponibles</span>
          <b>{mapa?.resumen.DISPONIBLE ?? '—'}</b>
        </div>
        <div className="kpi ambar">
          <span>En reserva</span>
          <b>{mapa?.resumen.EN_RESERVA ?? '—'}</b>
        </div>
        <div className="kpi rojo">
          <span>Ocupados</span>
          <b>{mapa?.resumen.OCUPADO ?? '—'}</b>
        </div>
        <div className="kpi azul">
          <span>Alertas y novedades</span>
          <b>{abiertas}</b>
        </div>
      </div>
      <div className="rejilla">
        <div>
          <Tarjeta titulo="Mapa del parqueadero">
            {mapa ? (
              <Plano mapa={mapa} placas={placas} />
            ) : (
              <p className="vacio-texto">Cargando el plano…</p>
            )}
          </Tarjeta>
          <Tarjeta titulo="Vehículos dentro">
            <TablaEstancias estancias={estancias} mapa={mapa} />
          </Tarjeta>
        </div>
        <div>
          <EnLaEntrada />
          <Tarjeta titulo="Alertas y novedades">
            <Alertas
              incidencias={incidencias}
              estancias={estancias}
              mapa={mapa}
            />
          </Tarjeta>
          <Tarjeta titulo="Registro de acciones">
            <Registro acciones={acciones} />
          </Tarjeta>
        </div>
      </div>
    </>
  );
}

function TablaEstancias({
  estancias,
  mapa,
}: {
  estancias: EstanciaDentro[] | null;
  mapa: Mapa | null;
}) {
  const ahora = useAhora();
  if (!estancias) return <p className="vacio-texto">Cargando…</p>;
  if (!estancias.length) {
    return (
      <p className="vacio-texto">
        No hay vehículos dentro. Empiece leyendo una placa en «Simulación de
        eventos».
      </p>
    );
  }
  return (
    <div className="desborde">
      <table className="tabla">
        <thead>
          <tr>
            <th>Estancia</th>
            <th>Placa</th>
            <th>Puesto</th>
            <th>Ingreso</th>
            <th>Ubicación</th>
            <th>Pago</th>
            <th>Acción</th>
          </tr>
        </thead>
        <tbody>
          {estancias.map((e) => (
            <tr key={e.id_estancia}>
              <td className="nw">{e.codigo}</td>
              <td>
                <PlacaConMarcas estancia={e} />
              </td>
              <td className="nw">{e.puesto ?? '—'}</td>
              <td className="nw">{aHora(e.fecha_hora_ingreso)}</td>
              <td>
                <EstadoOcupacion estancia={e} />
              </td>
              <td>
                <EstadoPago estancia={e} ahora={ahora} />
              </td>
              <td>
                {e.ocupacion !== 'CONFIRMADA' && mapa ? (
                  <RegistrarPuesto estancia={e} mapa={mapa} />
                ) : debePagar(e, ahora) ? (
                  <Link
                    className="enlace"
                    to={`/panel/pagos?e=${e.id_estancia}`}
                  >
                    Cobrar
                  </Link>
                ) : (
                  <Link className="enlace" to="/panel/salidas">
                    Validar salida
                  </Link>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** RN-01, RN-04: the attendant saw the vehicle and records its real spot. */
function RegistrarPuesto({
  estancia,
  mapa,
}: {
  estancia: Pick<EstanciaDentro, 'id_estancia' | 'puesto'>;
  mapa: Mapa;
}) {
  const { api } = useEncargado();
  const { recargar } = useDatosPanel();
  const { ejecutar, ocupado } = useAccionEncargado();
  const opciones = mapa.puestos.filter(
    (p) => p.estado === 'DISPONIBLE' || p.codigo === estancia.puesto,
  );
  const [codigo, setCodigo] = useState(estancia.puesto ?? '');
  const elegido = codigo || opciones[0]?.codigo || '';
  return (
    <div className="acciones">
      <select
        aria-label="Puesto real"
        value={elegido}
        onChange={(e) => setCodigo(e.target.value)}
      >
        {opciones.map((p) => (
          <option key={p.codigo} value={p.codigo}>
            {p.codigo}
            {p.codigo === estancia.puesto ? ' (asignado)' : ''}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="enlace"
        disabled={ocupado || !elegido}
        onClick={() =>
          ejecutar(async () => {
            await api.confirmarPuesto(estancia.id_estancia, elegido);
            await recargar();
          }, `Puesto ${elegido} registrado.`)
        }
      >
        Registrar puesto
      </button>
    </div>
  );
}

function Alertas({
  incidencias,
  estancias,
  mapa,
}: {
  incidencias: Incidencia[] | null;
  estancias: EstanciaDentro[] | null;
  mapa: Mapa | null;
}) {
  if (!incidencias) return <p className="vacio-texto">Cargando…</p>;
  if (!incidencias.length) {
    return <p className="vacio-texto">Sin alertas ni novedades pendientes.</p>;
  }
  return (
    <>
      {incidencias.map((i) => (
        <Alerta
          key={i.id_incidencia}
          incidencia={i}
          estancia={estancias?.find((e) => e.id_estancia === i.id_estancia)}
          mapa={mapa}
        />
      ))}
    </>
  );
}

function Alerta({
  incidencia: i,
  estancia,
  mapa,
}: {
  incidencia: Incidencia;
  estancia?: EstanciaDentro;
  mapa: Mapa | null;
}) {
  const { api } = useEncargado();
  const { recargar } = useDatosPanel();
  const { ejecutar, ocupado } = useAccionEncargado();
  const [solucion, setSolucion] = useState('');
  const tono = i.origen === 'SISTEMA' ? 'rojo' : 'ambar';
  const cambiar = (accion: () => Promise<unknown>, exito: string) =>
    ejecutar(async () => {
      await accion();
      await recargar();
    }, exito);

  return (
    <div className={`alerta ${tono}`}>
      <div className="fila">
        <b>
          {INCIDENCIAS[i.tipo]}
          {i.puesto && ` · ${i.puesto}`}
        </b>
        <Etiqueta tono={i.estado === 'PENDIENTE' ? 'rojo' : 'ambar'}>
          {ESTADOS_INCIDENCIA[i.estado]}
        </Etiqueta>
      </div>
      <div>
        {i.codigo_estancia} · {i.placa ?? 'sin placa'} ·{' '}
        {aHora(i.fecha_reporte)}
        {i.origen === 'CONDUCTOR' ? ' · reportada por el conductor' : ''}
      </div>
      {i.observacion && <div>«{i.observacion}»</div>}
      {i.tipo === 'PLACA_YA_DENTRO' && (
        <div>
          Revise el vehículo de la entrada y el que está dentro
          {i.puesto && ` (puesto ${i.puesto})`}: uno de los dos usa una placa
          que no es la suya. Mientras tanto, la salida de esta placa es manual.
        </div>
      )}
      {estancia && estancia.ocupacion !== 'CONFIRMADA' && mapa && (
        <RegistrarPuesto estancia={estancia} mapa={mapa} />
      )}
      <div className="acciones">
        {i.estado === 'PENDIENTE' ? (
          <button
            type="button"
            className="enlace"
            disabled={ocupado}
            onClick={() =>
              cambiar(
                () => api.revisar(i.id_incidencia),
                'Novedad en revisión.',
              )
            }
          >
            Revisar
          </button>
        ) : (
          <>
            <input
              aria-label="Solución registrada"
              placeholder="Solución registrada"
              maxLength={300}
              value={solucion}
              onChange={(e) => setSolucion(e.target.value)}
            />
            <button
              type="button"
              className="enlace"
              disabled={ocupado || !solucion.trim()}
              onClick={() =>
                cambiar(
                  () => api.resolver(i.id_incidencia, solucion.trim()),
                  'Novedad resuelta.',
                )
              }
            >
              Resolver
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** The vehicle at the gate, and RN-09: a driver without a phone. */
function EnLaEntrada() {
  const { api } = useEncargado();
  const { mapa, recargar } = useDatosPanel();
  const { datos, recargar: recargarEntrada } = useDelEncargado(
    api.entradaActual,
    2000,
  );
  const { ejecutar, ocupado } = useAccionEncargado();
  const destinos = mapa?.zonas.filter((z) => z.es_destino) ?? [];
  const [zona, setZona] = useState('');
  const e = datos?.estancia;
  const hacer = useCallback(
    (accion: () => Promise<unknown>, exito: string) =>
      ejecutar(async () => {
        await accion();
        await Promise.all([recargar(), recargarEntrada()]);
      }, exito),
    [ejecutar, recargar, recargarEntrada],
  );

  let cuerpo;
  if (e?.motivo_cierre === 'PARQUEADERO_LLENO') {
    cuerpo = (
      <p>
        La solicitud de <b>{e.placa}</b> se cerró: no quedan puestos.
      </p>
    );
  } else if (
    !e ||
    ['CANCELADA', 'CERRADA', 'ACTIVA', 'PAGADA'].includes(e.estado)
  ) {
    cuerpo = <p className="vacio-texto">No hay un vehículo esperando.</p>;
  } else if (e.estado === 'EN_ESPERA') {
    cuerpo = (
      <Nota tono="ambar" titulo={`Placa por corregir: ${e.placa_leida || '—'}`}>
        <Link className="enlace" to="/panel/placas">
          Corregir la placa
        </Link>
      </Nota>
    );
  } else if (!e.puesto) {
    cuerpo = (
      <>
        <p>
          Placa <b>{e.placa}</b> ·{' '}
          {datos?.qr === 'ABIERTA'
            ? 'el conductor está eligiendo su destino.'
            : 'QR en pantalla, aún sin escanear.'}
        </p>
        {datos?.qr !== 'ABIERTA' && (
          <>
            <p className="menor">
              Si el conductor no tiene celular o conexión, asígnele el puesto
              desde aquí e indíqueselo de palabra (RN-09).
            </p>
            <div className="acciones">
              <select
                aria-label="Destino del conductor"
                value={zona || destinos[0]?.id_zona || ''}
                onChange={(ev) => setZona(ev.target.value)}
              >
                {destinos.map((z) => (
                  <option key={z.id_zona} value={z.id_zona}>
                    {z.nombre}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="boton secundario pequeno"
                disabled={ocupado || !destinos.length}
                onClick={() =>
                  hacer(
                    () =>
                      api.asignarPuesto(
                        e.id_estancia,
                        zona || destinos[0].id_zona,
                      ),
                    'Puesto asignado. Indíqueselo al conductor.',
                  )
                }
              >
                Atender sin celular
              </button>
            </div>
          </>
        )}
      </>
    );
  } else {
    cuerpo = (
      <>
        <p>
          Placa <b>{e.placa}</b> · puesto <b>{e.puesto.codigo}</b> en{' '}
          {e.destino ?? '—'}.
        </p>
        <button
          type="button"
          className="boton sim pequeno"
          disabled={ocupado}
          onClick={() =>
            hacer(
              () => api.talanquera(e.id_estancia),
              'Talanquera levantada (simulado).',
            )
          }
        >
          Levantar la talanquera (simulado)
        </button>
      </>
    );
  }
  return <Tarjeta titulo="En la entrada">{cuerpo}</Tarjeta>;
}
