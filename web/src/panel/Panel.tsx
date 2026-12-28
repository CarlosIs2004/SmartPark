import { useCallback } from 'react';
import { Link, NavLink, Outlet, useOutletContext } from 'react-router';
import { obtenerMapa } from '../api/parqueo';
import type { EnEspera, EstanciaDentro, Incidencia, Mapa } from '../api/tipos';
import { Barra } from '../comun/Piezas';
import { useDelEncargado, useEncargado } from '../comun/SesionEncargado';
import { useAhora } from '../comun/hooks';
import { debePagar } from './piezas';

/** What every tab reads, asked once for the whole panel. */
export interface DatosPanel {
  mapa: Mapa | null;
  estancias: EstanciaDentro[] | null;
  incidencias: Incidencia[] | null;
  enEspera: EnEspera[] | null;
  recargar: () => Promise<void>;
}

export const useDatosPanel = () => useOutletContext<DatosPanel>();

const PESTANAS = [
  { a: '/panel', texto: 'Panel general y alertas', codigo: 'P-09' },
  {
    a: '/panel/placas',
    texto: 'Registro y corrección de placas',
    codigo: 'P-04',
  },
  { a: '/panel/pagos', texto: 'Estancia y pago', codigo: 'P-05' },
  {
    a: '/panel/salidas',
    texto: 'Validación y cierre de salida',
    codigo: 'P-06',
  },
  { a: '/panel/mensuales', texto: 'Conductores mensuales', codigo: 'RF-21' },
  { a: '/panel/encargados', texto: 'Cuentas de encargado', codigo: 'P-11' },
  { a: '/panel/simulacion', texto: 'Simulación de eventos', codigo: 'RF-20' },
  { a: '/panel/configuracion', texto: 'Configuración', codigo: 'RF-17' },
] as const;

export function Panel() {
  const { api, username, salir } = useEncargado();
  const ahora = useAhora();
  const mapa = useDelEncargado(obtenerMapa, 3000);
  const estancias = useDelEncargado(api.estancias, 3000);
  const incidencias = useDelEncargado(api.incidencias, 3000);
  const enEspera = useDelEncargado(api.enEspera, 3000);
  const { recargar: r1 } = mapa;
  const { recargar: r2 } = estancias;
  const { recargar: r3 } = incidencias;
  const { recargar: r4 } = enEspera;
  const recargar = useCallback(async () => {
    await Promise.all([r1(), r2(), r3(), r4()]);
  }, [r1, r2, r3, r4]);

  const insignias: Record<string, [number, string?]> = {
    '/panel': [incidencias.datos?.length ?? 0],
    '/panel/placas': [enEspera.datos?.length ?? 0],
    '/panel/pagos': [
      estancias.datos?.filter((e) => debePagar(e, ahora)).length ?? 0,
      'azul',
    ],
  };
  const error =
    estancias.error ?? incidencias.error ?? enEspera.error ?? mapa.error;

  return (
    <div className="pagina">
      <Barra titulo="Panel del encargado">
        <Link to="/entrada" className="pastilla" target="_blank">
          Abrir pantalla de entrada ↗
        </Link>
        <span className="usuario">
          Encargado: <b>{username}</b> ·{' '}
          <button type="button" onClick={salir}>
            Cerrar sesión
          </button>
        </span>
      </Barra>
      <div className="panel">
        <nav className="menu" aria-label="Secciones del panel">
          {PESTANAS.map(({ a, texto, codigo }) => {
            const [cuenta, tono] = insignias[a] ?? [0];
            return (
              <NavLink key={a} to={a} end>
                <span>{texto}</span>
                {cuenta > 0 ? (
                  <span
                    className={`insignia ${tono ?? ''}`}
                    aria-label={`${cuenta} pendientes`}
                  >
                    {cuenta}
                  </span>
                ) : (
                  <span className="menor" aria-hidden>
                    {codigo}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
        <main className="contenido">
          {error && error.estado !== 401 && (
            <div className="nota rojo" role="alert">
              {error.message}
            </div>
          )}
          <Outlet
            context={
              {
                mapa: mapa.datos,
                estancias: estancias.datos,
                incidencias: incidencias.datos,
                enEspera: enEspera.datos,
                recargar,
              } satisfies DatosPanel
            }
          />
        </main>
      </div>
    </div>
  );
}
