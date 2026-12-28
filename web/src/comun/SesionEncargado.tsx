import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ErrorApi } from '../api/cliente';
import { identidad } from '../api/identidad';
import { apiEncargado, type ApiEncargado } from '../api/parqueo';
import { Barra, Campo } from './Piezas';
import { PrimerIngreso } from './PrimerIngreso';
import { useAccion, useConsulta } from './hooks';

// Shared by the tabs of this browser: the entrance screen and the panel.
const CLAVE = 'smartpark.encargado';
// Identidad still names the attendant ADMINISTRADOR; the services decide access.
const ROLES = ['ENCARGADO', 'ADMINISTRADOR'];
export const esDeEncargado = (cuenta: { roles: string[] }) =>
  cuenta.roles.some((rol) => ROLES.includes(rol));

interface Guardada {
  token: string;
  username: string;
}
interface Sesion extends Guardada {
  api: ApiEncargado;
  salir: () => void;
}

const Contexto = createContext<Sesion | null>(null);

export function useEncargado() {
  const sesion = useContext(Contexto);
  if (!sesion) throw new Error('Falta RequiereEncargado');
  return sesion;
}

const leer = (): Guardada | null => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
  } catch {
    return null;
  }
};

export function RequiereEncargado({ children }: { children: ReactNode }) {
  const [guardada, setGuardada] = useState(leer);
  const salir = useCallback(() => {
    localStorage.removeItem(CLAVE);
    setGuardada(null);
  }, []);
  const sesion = useMemo(
    () => guardada && { ...guardada, api: apiEncargado(guardada.token), salir },
    [guardada, salir],
  );
  if (!sesion) {
    return (
      <Ingreso
        alEntrar={(nueva) => {
          localStorage.setItem(CLAVE, JSON.stringify(nueva));
          setGuardada(nueva);
        }}
      />
    );
  }
  return <Contexto value={sesion}>{children}</Contexto>;
}

/** Queries of the attendant: an expired session goes back to the login. */
export function useDelEncargado<T>(
  consultar: () => Promise<T>,
  cadaMs?: number,
) {
  const { salir } = useEncargado();
  return useConsulta(consultar, cadaMs, (e) => e.estado === 401 && salir());
}

export function useAccionEncargado(alFallar?: (error: unknown) => void) {
  const { salir } = useEncargado();
  return useAccion((e) => {
    if (e instanceof ErrorApi && e.estado === 401) salir();
    else alFallar?.(e);
  });
}

function Ingreso({ alEntrar }: { alEntrar: (sesion: Guardada) => void }) {
  const { ejecutar, ocupado } = useAccion();
  const [activando, setActivando] = useState(false);
  const entrar = (username: string, clave: string) =>
    ejecutar(async () => {
      const { access_token: token } = await identidad.login(username, clave);
      const perfil = await identidad.perfil(token);
      if (!esDeEncargado(perfil)) {
        throw new ErrorApi(403, 'Esta cuenta no es de encargado.');
      }
      alEntrar({ token, username: perfil.username });
    });
  if (activando) {
    return (
      <div className="pagina">
        <Barra titulo="Encargado" />
        <main className="centro">
          <div className="ingreso pila">
            <PrimerIngreso
              usuario=""
              alActivar={(username, clave) => {
                setActivando(false);
                void entrar(username, clave);
              }}
              alVolver={() => setActivando(false)}
            />
          </div>
        </main>
      </div>
    );
  }
  return (
    <div className="pagina">
      <Barra titulo="Encargado" />
      <main className="centro">
        <form
          className="tarjeta ingreso"
          onSubmit={(e) => {
            e.preventDefault();
            const datos = new FormData(e.currentTarget);
            void entrar(
              String(datos.get('usuario')).trim(),
              String(datos.get('clave')),
            );
          }}
        >
          <h1>Acceso del encargado</h1>
          <Campo etiqueta="Usuario">
            {(id) => (
              <input id={id} name="usuario" autoComplete="username" required />
            )}
          </Campo>
          <Campo etiqueta="Contraseña">
            {(id) => (
              <input
                id={id}
                name="clave"
                type="password"
                autoComplete="current-password"
                required
              />
            )}
          </Campo>
          <button className="boton primario" disabled={ocupado}>
            Ingresar
          </button>
          <button
            type="button"
            className="enlace"
            onClick={() => setActivando(true)}
          >
            Primer ingreso: definir mi contraseña
          </button>
          <p className="menor">
            Cada encargado tiene su propio usuario; no hay cuentas compartidas.
          </p>
        </form>
      </main>
    </div>
  );
}
