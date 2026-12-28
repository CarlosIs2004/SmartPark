import { useCallback } from 'react';
import { identidad } from '../api/identidad';
import type { Cuenta, EstadoCuenta } from '../api/tipos';
import { Etiqueta, Nota, type Tono } from '../comun/Piezas';
import {
  esDeEncargado,
  useAccionEncargado,
  useDelEncargado,
  useEncargado,
} from '../comun/SesionEncargado';
import { aFecha, aHora } from '../comun/formato';
import { NuevaCuenta } from './NuevaCuenta';
import { ReenviarCodigo } from './ReenviarCodigo';
import { Tarjeta } from './piezas';

const ESTADOS: Record<EstadoCuenta, [Tono, string]> = {
  PENDIENTE: ['ambar', 'Pendiente de activación'],
  HABILITADA: ['verde', 'Habilitada'],
  DESHABILITADA: ['gris', 'Deshabilitada'],
};
const ACCIONES: Record<string, string> = {
  CUENTA_CREADA: 'creó la cuenta',
  CUENTA_ACTIVADA: 'activó la cuenta',
  CUENTA_HABILITADA: 'habilitó la cuenta',
  CUENTA_DESHABILITADA: 'deshabilitó la cuenta',
};

/** P-11: accounts of the attendants (RF-24). */
export function Encargados() {
  const { token } = useEncargado();
  const cuentas = useDelEncargado(
    useCallback(() => identidad.cuentas(token), [token]),
    10000,
  );
  const registro = useDelEncargado(
    useCallback(() => identidad.auditoria(token), [token]),
    10000,
  );
  const recargar = async () => {
    await Promise.all([cuentas.recargar(), registro.recargar()]);
  };
  const error = cuentas.error ?? registro.error;

  return (
    <>
      <h1>Cuentas de encargado</h1>
      {error && error.estado !== 401 && (
        <Nota tono="ambar">
          No se pudo consultar las cuentas en Identidad. {error.message}
        </Nota>
      )}
      <div className="rejilla">
        <div>
          <Tarjeta titulo="Encargados">
            {!cuentas.datos ? (
              <p className="vacio-texto">Cargando…</p>
            ) : (
              <div className="desborde">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Usuario</th>
                      <th>Nombre</th>
                      <th>Estado</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {cuentas.datos.filter(esDeEncargado).map((c) => (
                      <Fila
                        key={c.id_usuario}
                        cuenta={c}
                        alCambiar={recargar}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
          <Tarjeta titulo="Registro de cambios en las cuentas">
            {!registro.datos?.length ? (
              <p className="vacio-texto">Aún no hay cambios registrados.</p>
            ) : (
              <ul className="registro">
                {registro.datos.map((r) => (
                  <li key={r.id_registro}>
                    <time dateTime={r.fecha_hora}>
                      {aFecha(r.fecha_hora)} {aHora(r.fecha_hora)}
                    </time>
                    <b>{r.autor}</b> {ACCIONES[r.accion] ?? r.accion}{' '}
                    {r.cuenta !== r.autor && <b>{r.cuenta}</b>}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
        </div>
        <div>
          <NuevaCuenta tipo="encargados" alCrear={recargar} />
        </div>
      </div>
    </>
  );
}

function Fila({
  cuenta: c,
  alCambiar,
}: {
  cuenta: Cuenta;
  alCambiar: () => Promise<void>;
}) {
  const { token, username } = useEncargado();
  const { ejecutar, ocupado } = useAccionEncargado();
  const [tono, texto] = ESTADOS[c.estado];
  const habilitar = c.estado === 'DESHABILITADA';

  return (
    <tr>
      <td>{c.username}</td>
      <td>
        {c.nombres} {c.apellidos}
        <small>{c.correo}</small>
      </td>
      <td>
        <Etiqueta tono={tono}>{texto}</Etiqueta>
      </td>
      <td>
        {c.username === username ? (
          <span className="menor">Su cuenta</span>
        ) : (
          <div className="acciones">
            {c.estado === 'PENDIENTE' && (
              <ReenviarCodigo username={c.username} />
            )}
            <button
              type="button"
              className="enlace"
              disabled={ocupado}
              onClick={() =>
                ejecutar(
                  async () => {
                    await identidad.cambiarEstado(
                      token,
                      c.id_usuario,
                      habilitar,
                    );
                    await alCambiar();
                  },
                  `Cuenta ${c.username} ${habilitar ? 'habilitada' : 'deshabilitada'}.`,
                )
              }
            >
              {habilitar ? 'Habilitar' : 'Deshabilitar'}
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}
