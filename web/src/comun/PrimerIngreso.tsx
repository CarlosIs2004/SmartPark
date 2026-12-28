import { useState } from 'react';
import { ErrorApi } from '../api/cliente';
import { identidad } from '../api/identidad';
import { Campo, Nota } from './Piezas';
import { useAccion } from './hooks';

/**
 * P-08 and P-10: the holder of a new account defines the password with the
 * six digit code sent by e-mail, valid for 10 minutes (RF-19, RF-24).
 */
export function PrimerIngreso({
  usuario,
  alActivar,
  alVolver,
}: {
  usuario: string;
  alActivar: (username: string, clave: string) => void;
  alVolver: () => void;
}) {
  const [username, setUsername] = useState(usuario);
  const [codigo, setCodigo] = useState('');
  const [clave, setClave] = useState('');
  const [error, setError] = useState('');
  const { ejecutar, ocupado } = useAccion();

  const activar = () =>
    ejecutar(async () => {
      setError('');
      try {
        await identidad.verificar(username.trim(), codigo, clave);
      } catch (e) {
        if (e instanceof ErrorApi && e.estado === 400) {
          setError(
            'Código incorrecto, vencido o ya usado. Revise el correo o solicite uno nuevo.',
          );
          return;
        }
        throw e;
      }
      alActivar(username.trim(), clave);
    }, 'Cuenta activada.');

  return (
    <>
      <h1>Active su cuenta</h1>
      <Nota tono="azul" titulo="Revise su correo">
        Al registrar su cuenta le enviamos un código de 6 dígitos. Vence a los
        10 minutos y sirve una sola vez.
      </Nota>
      <form
        className="tarjeta pila"
        onSubmit={(e) => {
          e.preventDefault();
          void activar();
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
        <Campo etiqueta="Contraseña nueva (mínimo 10 caracteres)">
          {(i) => (
            <input
              id={i}
              type="password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              autoComplete="new-password"
              minLength={10}
              maxLength={72}
              required
            />
          )}
        </Campo>
        {error && <Nota tono="rojo">{error}</Nota>}
        <button
          className="boton primario"
          disabled={ocupado || !/^\d{6}$/.test(codigo) || clave.length < 10}
        >
          Activar e ingresar
        </button>
        <button
          type="button"
          className="boton secundario"
          disabled={ocupado || !username.trim()}
          onClick={() =>
            ejecutar(
              () => identidad.reenviar(username.trim()),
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
    </>
  );
}
