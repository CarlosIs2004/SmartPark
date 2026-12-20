import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { ErrorApi } from '../api/cliente';
import { identidad } from '../api/identidad';
import { misMensualidades } from '../api/parqueo';
import { Campo, Etiqueta, Nota } from '../comun/Piezas';
import { aDinero, aFecha } from '../comun/formato';
import { useAccion, useConsulta } from '../comun/hooks';
import { Movil } from '../conductor/Movil';

// Apart from the attendant session: both can be open in the same browser.
const CLAVE = 'smartpark.cuenta';
const NO_VERIFICADO = 'Correo no verificado';

interface Sesion {
  token: string;
  username: string;
}

const leer = (): Sesion | null => {
  try {
    return JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
  } catch {
    return null;
  }
};

/** P-00 and P-08 of the monthly driver (RF-19, RF-22). */
export function Cuenta() {
  const [sesion, setSesion] = useState(leer);
  const entrar = (nueva: Sesion) => {
    localStorage.setItem(CLAVE, JSON.stringify(nueva));
    setSesion(nueva);
  };
  const salir = useCallback(() => {
    localStorage.removeItem(CLAVE);
    setSesion(null);
  }, []);
  return sesion ? (
    <MiCuenta sesion={sesion} salir={salir} />
  ) : (
    <Ingreso alEntrar={entrar} />
  );
}

function Ingreso({ alEntrar }: { alEntrar: (s: Sesion) => void }) {
  const [username, setUsername] = useState('');
  const [clave, setClave] = useState('');
  const [verificando, setVerificando] = useState(false);
  const [error, setError] = useState('');
  const { ejecutar, ocupado } = useAccion();

  const ingresar = () =>
    ejecutar(async () => {
      setError('');
      try {
        const { access_token: token } = await identidad.login(
          username.trim(),
          clave,
        );
        const perfil = await identidad.perfil(token);
        alEntrar({ token, username: perfil.username });
      } catch (e) {
        if (e instanceof ErrorApi && e.message === NO_VERIFICADO) {
          setVerificando(true);
          return;
        }
        if (e instanceof ErrorApi && e.estado === 401) {
          setError('Usuario o contraseña incorrectos.');
          return;
        }
        throw e;
      }
    });

  if (verificando) {
    return (
      <Verificacion
        username={username.trim()}
        alVolver={() => setVerificando(false)}
        alVerificar={() => {
          setVerificando(false);
          void ingresar();
        }}
      />
    );
  }

  return (
    <Movil>
      <h1>Mi cuenta</h1>
      <p className="menor">
        Para conductores mensuales. Si llega como conductor ocasional, no
        necesita cuenta: escanee el código QR de la entrada.
      </p>
      <form
        className="tarjeta pila"
        onSubmit={(e) => {
          e.preventDefault();
          void ingresar();
        }}
      >
        <Campo etiqueta="Usuario">
          {(i) => (
            <input
              id={i}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              required
            />
          )}
        </Campo>
        <Campo etiqueta="Contraseña">
          {(i) => (
            <input
              id={i}
              type="password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              autoComplete="current-password"
              required
            />
          )}
        </Campo>
        {error && <Nota tono="rojo">{error}</Nota>}
        <button className="boton primario" disabled={ocupado}>
          Iniciar sesión
        </button>
      </form>
      <p className="menor centrado">
        El encargado registra a los conductores mensuales. Si aún no tiene
        cuenta, solicítela en el parqueadero.
      </p>
      <Link className="enlace" to="/estancia">
        Volver a mi estancia
      </Link>
    </Movil>
  );
}

/** P-08: the six digit code sent by e-mail, valid for 10 minutes. */
function Verificacion({
  username,
  alVolver,
  alVerificar,
}: {
  username: string;
  alVolver: () => void;
  alVerificar: () => void;
}) {
  const [codigo, setCodigo] = useState('');
  const [error, setError] = useState('');
  const { ejecutar, ocupado } = useAccion();
  const valido = /^\d{6}$/.test(codigo);

  return (
    <Movil>
      <h1>Verifique su cuenta</h1>
      <Nota tono="azul" titulo="Revise su correo">
        Enviamos un código de 6 dígitos a la dirección registrada para{' '}
        <b>{username}</b>. Vence a los 10 minutos y sirve una sola vez.
      </Nota>
      <form
        className="tarjeta pila"
        onSubmit={(e) => {
          e.preventDefault();
          void ejecutar(async () => {
            setError('');
            try {
              await identidad.verificar(username, codigo);
            } catch (e) {
              if (e instanceof ErrorApi && e.estado === 400) {
                setError(
                  'Código incorrecto, vencido o ya usado. Revise el correo o solicite uno nuevo.',
                );
                return;
              }
              throw e;
            }
            alVerificar();
          }, 'Cuenta verificada.');
        }}
      >
        <div className="codigo-campo">
          <Campo etiqueta="Código de verificación">
            {(i) => (
              <input
                id={i}
                value={codigo}
                onChange={(e) =>
                  setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="••••••"
                required
              />
            )}
          </Campo>
        </div>
        {error && <Nota tono="rojo">{error}</Nota>}
        <button className="boton primario" disabled={ocupado || !valido}>
          Verificar e ingresar
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado}
          onClick={() =>
            ejecutar(
              () => identidad.reenviar(username),
              'Si la cuenta está pendiente, le enviamos un código nuevo.',
            )
          }
        >
          Enviar un código nuevo
        </button>
      </form>
      <button type="button" className="enlace" onClick={alVolver}>
        Volver
      </button>
    </Movil>
  );
}

function MiCuenta({ sesion, salir }: { sesion: Sesion; salir: () => void }) {
  const { datos, error } = useConsulta(
    useCallback(() => misMensualidades(sesion.token), [sesion.token]),
    30000,
    (e) => e.estado === 401 && salir(),
  );
  const vigente = datos?.find((m) => m.vigente);

  return (
    <Movil
      estado={
        <button
          type="button"
          className="pastilla"
          style={{ border: 'none' }}
          onClick={salir}
        >
          Cerrar sesión
        </button>
      }
    >
      <h1>Hola, {sesion.username}</h1>
      {error && error.estado !== 401 && (
        <Nota tono="rojo">{error.message}</Nota>
      )}
      {!datos ? (
        <Nota tono="gris">Cargando su mensualidad…</Nota>
      ) : vigente ? (
        <Nota tono="verde" titulo="Mensualidad vigente">
          Placa <b>{vigente.placa}</b> hasta el {aFecha(vigente.fecha_fin)}. Su
          placa se reconoce en la entrada y la salida: no paga por estancia.
        </Nota>
      ) : (
        <Nota tono="ambar" titulo="Sin mensualidad vigente">
          Renuévela con el encargado. Mientras tanto, cada estancia se cobra por
          fracción.
        </Nota>
      )}
      {!!datos?.length && (
        <section className="tarjeta pila">
          <h2>Mis mensualidades</h2>
          <ul className="lista">
            {datos.map((m) => (
              <li key={m.id_mensualidad}>
                <span>
                  <b>{m.placa}</b> · {aDinero(m.valor)}
                  <small>
                    {aFecha(m.fecha_inicio)} al {aFecha(m.fecha_fin)}
                  </small>
                </span>
                <Etiqueta tono={m.vigente ? 'verde' : 'gris'}>
                  {m.vigente ? 'Vigente' : 'Vencida'}
                </Etiqueta>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="tarjeta pila">
        <h2>Al llegar al parqueadero</h2>
        <p>
          Escanee el código QR de la pantalla de la entrada para elegir su
          destino y recibir su puesto, igual que un conductor ocasional.
        </p>
      </section>
      <Link className="enlace" to="/estancia">
        Volver a mi estancia
      </Link>
    </Movil>
  );
}
