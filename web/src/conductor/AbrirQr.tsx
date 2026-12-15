import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ErrorApi, mensajeDe } from '../api/cliente';
import { apiConductor } from '../api/parqueo';
import { acceso } from './acceso';
import { Mensaje } from './Movil';

/**
 * Address inside the QR. The token comes after the #, which browsers never send
 * to a server, and is taken out of the address bar at once.
 */
export function AbrirQr() {
  const ir = useNavigate();
  const [token] = useState(() => location.hash.slice(1));
  const [error, setError] = useState('');

  useEffect(() => {
    history.replaceState(history.state, '', '/c');
    let vigente = true;
    apiConductor(token)
      .abrirSesion()
      .then(() => {
        if (!vigente) return;
        acceso.guardar(token);
        void ir('/estancia', { replace: true });
      })
      .catch(
        (e) =>
          vigente &&
          setError(
            e instanceof ErrorApi && e.estado === 401
              ? 'Este código ya no es válido o ya se usó.'
              : mensajeDe(e),
          ),
      );
    return () => {
      vigente = false;
    };
  }, [token, ir]);

  if (!error) return <Mensaje tono="gris" titulo="Abriendo su solicitud…" />;
  return (
    <Mensaje
      tono="rojo"
      titulo="Acceso no válido"
      accion={
        <Link className="boton primario" to="/">
          Ir al inicio
        </Link>
      }
    >
      {error} Si está en la entrada, escanee el código que muestra la pantalla.
    </Mensaje>
  );
}
