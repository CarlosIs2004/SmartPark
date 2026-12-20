import { Link } from 'react-router';
import { obtenerMapa } from '../api/parqueo';
import { useConsulta } from '../comun/hooks';
import { acceso } from './acceso';
import { Movil } from './Movil';

/** P-00 */
export function Inicio() {
  const { datos: mapa } = useConsulta(obtenerMapa, 5000);
  return (
    <Movil>
      <h1>Encuentre su puesto más cercano</h1>
      <section className="tarjeta pila">
        {acceso.leer() ? (
          <>
            <p>Tiene una estancia abierta en este celular.</p>
            <Link className="boton primario" to="/estancia">
              Ver mi estancia
            </Link>
          </>
        ) : (
          <p>
            Para ingresar, escanee con la cámara de su celular el código QR que
            aparece en la pantalla de la entrada.
          </p>
        )}
        <p className="menor">
          Puestos disponibles ahora: <b>{mapa?.resumen.DISPONIBLE ?? '—'}</b>
        </p>
      </section>
      <section className="tarjeta pila">
        <h2>¿Es conductor mensual?</h2>
        <p>Consulte su mensualidad o verifique su cuenta.</p>
        <Link className="boton secundario" to="/cuenta">
          Mi cuenta
        </Link>
      </section>
      <Link className="enlace" to="/panel">
        Acceso del encargado
      </Link>
    </Movil>
  );
}
