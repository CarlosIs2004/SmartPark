import { useCallback, useState } from 'react';
import { identidad } from '../api/identidad';
import type { MetodoPago } from '../api/tipos';
import { Campo, Etiqueta, Nota } from '../comun/Piezas';
import {
  esDeEncargado,
  useAccionEncargado,
  useDelEncargado,
  useEncargado,
} from '../comun/SesionEncargado';
import { aDinero, aFecha } from '../comun/formato';
import { NuevaCuenta } from './NuevaCuenta';
import { PLACA } from './Placas';
import { ReenviarCodigo } from './ReenviarCodigo';
import { Tarjeta } from './piezas';

/** RF-13 and RF-21: drivers with an account of Identidad and their monthly passes. */
export function Mensuales() {
  const { api, token } = useEncargado();
  const mensualidades = useDelEncargado(api.mensualidades, 5000);
  const cuentas = useDelEncargado(
    useCallback(() => identidad.cuentas(token), [token]),
    10000,
  );
  const { datos: configuracion } = useDelEncargado(api.configuracion, 30000);
  const [username, setUsername] = useState('');
  const conductores = cuentas.datos?.filter((c) => !esDeEncargado(c));

  return (
    <>
      <h1>Conductores mensuales</h1>
      <div className="rejilla">
        <div>
          <Tarjeta titulo="Mensualidades registradas">
            {!mensualidades.datos?.length ? (
              <p className="vacio-texto">Aún no hay mensualidades.</p>
            ) : (
              <div className="desborde">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Placa</th>
                      <th>Cuenta</th>
                      <th>Valor</th>
                      <th>Desde</th>
                      <th>Hasta</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mensualidades.datos.map((m) => (
                      <tr key={m.id_mensualidad}>
                        <td className="nw">
                          <b>{m.placa}</b>
                        </td>
                        <td>{m.username}</td>
                        <td>{aDinero(m.valor)}</td>
                        <td>{aFecha(m.fecha_inicio)}</td>
                        <td>{aFecha(m.fecha_fin)}</td>
                        <td>
                          <Etiqueta tono={m.vigente ? 'verde' : 'gris'}>
                            {m.vigente ? 'Vigente' : 'Vencida'}
                          </Etiqueta>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="menor">
              La mensualidad queda vigente desde el pago hasta el mismo día del
              mes siguiente. Con ella, la placa entra y sale sin pagar cada
              estancia (RF-22).
            </p>
          </Tarjeta>
          <Tarjeta titulo="Cuentas de conductores">
            {cuentas.error ? (
              <Nota tono="ambar">
                No se pudo consultar las cuentas en Identidad.{' '}
                {cuentas.error.message}
              </Nota>
            ) : !conductores ? (
              <p className="vacio-texto">Cargando…</p>
            ) : (
              <div className="desborde">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Usuario</th>
                      <th>Nombre</th>
                      <th>Cuenta</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {conductores.map((c) => (
                      <tr key={c.id_usuario}>
                        <td>{c.username}</td>
                        <td>
                          {c.nombres} {c.apellidos}
                          <small>
                            {c.identificacion} · {c.correo}
                            {c.telefono && ` · ${c.telefono}`}
                          </small>
                        </td>
                        <td>
                          <Etiqueta
                            tono={c.correo_verificado ? 'verde' : 'ambar'}
                          >
                            {c.correo_verificado
                              ? 'Verificado'
                              : 'Sin verificar'}
                          </Etiqueta>
                        </td>
                        <td>
                          {c.correo_verificado ? (
                            <button
                              type="button"
                              className="enlace"
                              onClick={() => setUsername(c.username)}
                            >
                              Registrar mensualidad
                            </button>
                          ) : (
                            <ReenviarCodigo username={c.username} />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
        </div>
        <div>
          <Registrar
            username={username}
            setUsername={setUsername}
            valor={configuracion?.valor_mensualidad}
            alRegistrar={mensualidades.recargar}
          />
          <NuevaCuenta tipo="conductores" alCrear={cuentas.recargar} />
        </div>
      </div>
    </>
  );
}

function Registrar({
  username,
  setUsername,
  valor,
  alRegistrar,
}: {
  username: string;
  setUsername: (u: string) => void;
  valor?: number;
  alRegistrar: () => Promise<void>;
}) {
  const { api } = useEncargado();
  const { ejecutar, ocupado } = useAccionEncargado();
  const [placa, setPlaca] = useState('');
  const [metodo, setMetodo] = useState<MetodoPago>('EFECTIVO');
  const [referencia, setReferencia] = useState('');
  const placaLista = PLACA.test(placa.trim().toUpperCase());
  const exigeReferencia = metodo !== 'EFECTIVO';

  return (
    <form
      className="tarjeta pila"
      onSubmit={(e) => {
        e.preventDefault();
        void ejecutar(async () => {
          await api.registrarMensualidad({
            username: username.trim(),
            placa: placa.trim().toUpperCase(),
            metodo,
            ...(exigeReferencia && { referencia: referencia.trim() }),
          });
          setPlaca('');
          setReferencia('');
          await alRegistrar();
        }, 'Mensualidad registrada.');
      }}
    >
      <h2>Registrar mensualidad</h2>
      <Campo etiqueta="Usuario de la cuenta">
        {(i) => (
          <input
            id={i}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="off"
            required
          />
        )}
      </Campo>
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
      <div className="formulario">
        <Campo etiqueta="Método de pago">
          {(i) => (
            <select
              id={i}
              value={metodo}
              onChange={(e) => setMetodo(e.target.value as MetodoPago)}
            >
              <option value="EFECTIVO">Efectivo</option>
              <option value="TARJETA">Tarjeta</option>
              <option value="TRANSFERENCIA">Transferencia</option>
            </select>
          )}
        </Campo>
        <Campo etiqueta="Referencia">
          {(i) => (
            <input
              id={i}
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              placeholder={exigeReferencia ? 'Obligatoria' : 'No aplica'}
              disabled={!exigeReferencia}
              required={exigeReferencia}
            />
          )}
        </Campo>
      </div>
      {valor !== undefined && (
        <p>
          Valor a cobrar: <b>{aDinero(valor)}</b>
        </p>
      )}
      <button
        className="boton primario"
        disabled={ocupado || !placaLista || !username.trim()}
      >
        Registrar y cobrar
      </button>
      <p className="menor">
        Solo para cuentas con el correo verificado. El conductor verifica su
        cuenta en su celular, en «Mi cuenta».
      </p>
    </form>
  );
}
