import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ErrorApi } from '../api/cliente';
import type { EstanciaDentro, Liquidacion, MetodoPago } from '../api/tipos';
import { Campo, Dato, Nota } from '../comun/Piezas';
import { useAccionEncargado, useEncargado } from '../comun/SesionEncargado';
import { aDinero, aHora, leerDinero } from '../comun/formato';
import { useAhora } from '../comun/hooks';
import { useDatosPanel } from './Panel';
import {
  debePagar,
  EstadoPago,
  graciaVencida,
  PlacaConMarcas,
  Tarjeta,
} from './piezas';

const METODOS: Record<MetodoPago, string> = {
  EFECTIVO: 'Efectivo',
  TARJETA: 'Tarjeta',
  TRANSFERENCIA: 'Transferencia',
};

export const duracion = (ms: number) => {
  const minutos = Math.max(0, Math.floor(ms / 60000));
  const horas = Math.floor(minutos / 60);
  return horas ? `${horas} h ${minutos % 60} min` : `${minutos} min`;
};

/** P-05 */
export function Pagos() {
  const { estancias } = useDatosPanel();
  const ahora = useAhora();
  const [parametros, setParametros] = useSearchParams();
  const pendientes = estancias?.filter((e) => debePagar(e, ahora)) ?? [];
  const elegida =
    pendientes.find((e) => e.id_estancia === parametros.get('e')) ??
    pendientes[0];

  return (
    <>
      <h1>Estancia y pago</h1>
      <div className="rejilla">
        <div>
          <Tarjeta titulo="Vehículos dentro">
            {!estancias?.length ? (
              <p className="vacio-texto">No hay vehículos dentro.</p>
            ) : (
              <div className="desborde">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th>Estancia</th>
                      <th>Placa</th>
                      <th>Puesto</th>
                      <th>Ingreso</th>
                      <th>Pago</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {estancias.map((e) => (
                      <tr
                        key={e.id_estancia}
                        className={
                          e.id_estancia === elegida?.id_estancia ? 'sel' : ''
                        }
                      >
                        <td className="nw">{e.codigo}</td>
                        <td>
                          <PlacaConMarcas estancia={e} />
                        </td>
                        <td>{e.puesto ?? '—'}</td>
                        <td>{aHora(e.fecha_hora_ingreso)}</td>
                        <td>
                          <EstadoPago estancia={e} ahora={ahora} />
                        </td>
                        <td>
                          {debePagar(e, ahora) && (
                            <button
                              type="button"
                              className="enlace"
                              onClick={() =>
                                setParametros({ e: e.id_estancia })
                              }
                            >
                              Cobrar
                            </button>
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
          {elegida ? (
            <Cobro key={elegida.id_estancia} estancia={elegida} ahora={ahora} />
          ) : (
            <Tarjeta titulo="Cobro">
              <p className="vacio-texto">
                No hay estancias con pago pendiente. Los conductores con
                mensualidad vigente no pagan por estancia.
              </p>
            </Tarjeta>
          )}
        </div>
      </div>
    </>
  );
}

function Cobro({
  estancia: e,
  ahora,
}: {
  estancia: EstanciaDentro;
  ahora: number;
}) {
  const { api } = useEncargado();
  const { recargar } = useDatosPanel();
  const [liquidacion, setLiquidacion] = useState<Liquidacion | null>(null);
  const { ejecutar, ocupado } = useAccionEncargado((error) => {
    // The charge expired or changed: it has to be calculated again.
    if (
      error instanceof ErrorApi &&
      ['SIN_LIQUIDACION', 'YA_PAGADA', 'MENSUALIDAD_VIGENTE'].includes(
        error.codigo ?? '',
      )
    ) {
      setLiquidacion(null);
      void recargar();
    }
  });
  const [metodo, setMetodo] = useState<MetodoPago>('EFECTIVO');
  const [referencia, setReferencia] = useState('');
  const [monto, setMonto] = useState('');

  const liquidar = () =>
    ejecutar(async () => {
      const nueva = await api.liquidar(e.id_estancia);
      setLiquidacion(nueva);
      setMonto(nueva.pendiente.toFixed(2));
    });

  const pagar = () =>
    ejecutar(async () => {
      const valor = leerDinero(monto);
      if (valor === null || valor !== liquidacion!.pendiente) {
        throw new ErrorApi(
          400,
          `El monto debe ser exactamente ${aDinero(liquidacion!.pendiente)}.`,
        );
      }
      await api.pagar(e.id_estancia, {
        monto: valor,
        metodo,
        ...(metodo !== 'EFECTIVO' && { referencia: referencia.trim() }),
      });
      setLiquidacion(null);
      await recargar();
    }, `Pago de ${e.placa} confirmado.`);

  const exigeReferencia = metodo !== 'EFECTIVO';
  const corte = liquidacion
    ? new Date(liquidacion.fecha_hora_corte).getTime()
    : ahora;

  return (
    <section className="tarjeta pila">
      <h2>
        Estancia {e.codigo} · {e.placa} · {e.puesto ?? '—'}
      </h2>
      {graciaVencida(e, ahora) && (
        <Nota tono="ambar" titulo="Venció el tiempo para salir">
          Se recalcula desde el ingreso y se cobra la diferencia (RN-08).
        </Nota>
      )}
      <dl>
        <Dato nombre="Hora de ingreso">{aHora(e.fecha_hora_ingreso)}</Dato>
        <Dato nombre="Hora de cobro">
          {liquidacion
            ? aHora(liquidacion.fecha_hora_corte)
            : `En curso · ${aHora(new Date(ahora).toISOString())}`}
        </Dato>
        <Dato nombre="Tiempo de permanencia">
          {duracion(corte - new Date(e.fecha_hora_ingreso).getTime())}
        </Dato>
        {liquidacion && (
          <>
            <Dato nombre={`Fracciones de ${liquidacion.minutos_fraccion} min`}>
              {liquidacion.fracciones}
            </Dato>
            <Dato nombre="Tarifa por fracción">
              {aDinero(liquidacion.valor_fraccion)}
            </Dato>
            <Dato nombre="Total desde el ingreso">
              {aDinero(liquidacion.total)}
            </Dato>
            {liquidacion.pagado > 0 && (
              <Dato nombre="Ya pagado">{aDinero(liquidacion.pagado)}</Dato>
            )}
            <div className="dato destacado">
              <dt>
                {liquidacion.pagado > 0
                  ? 'Diferencia a pagar'
                  : 'Total a pagar'}
              </dt>
              <dd>{aDinero(liquidacion.pendiente)}</dd>
            </div>
          </>
        )}
      </dl>
      {!liquidacion ? (
        <>
          <p className="menor">
            Las horas las registra el sistema y no se pueden editar (RF-09).
            Cuando el conductor vaya a pagar, detenga el tiempo.
          </p>
          <button
            type="button"
            className="boton peligro"
            disabled={ocupado}
            onClick={liquidar}
          >
            ⏹ Detener tiempo y calcular cobro
          </button>
        </>
      ) : (
        <form
          className="pila"
          onSubmit={(ev) => {
            ev.preventDefault();
            void pagar();
          }}
        >
          <div className="formulario">
            <Campo etiqueta="Método">
              {(i) => (
                <select
                  id={i}
                  value={metodo}
                  onChange={(ev) => setMetodo(ev.target.value as MetodoPago)}
                >
                  {Object.entries(METODOS).map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
              )}
            </Campo>
            <Campo etiqueta="Referencia">
              {(i) => (
                <input
                  id={i}
                  value={referencia}
                  onChange={(ev) => setReferencia(ev.target.value)}
                  placeholder={exigeReferencia ? 'Obligatoria' : 'No aplica'}
                  disabled={!exigeReferencia}
                  required={exigeReferencia}
                  maxLength={60}
                />
              )}
            </Campo>
          </div>
          <Campo etiqueta="Monto recibido (USD)">
            {(i) => (
              <input
                id={i}
                inputMode="decimal"
                value={monto}
                onChange={(ev) => setMonto(ev.target.value)}
                required
              />
            )}
          </Campo>
          <button className="boton primario" disabled={ocupado}>
            Confirmar pago (RF-10)
          </button>
          <button
            type="button"
            className="boton secundario"
            disabled={ocupado}
            onClick={liquidar}
          >
            Recalcular a esta hora
          </button>
          <p className="menor">
            El cobro calculado vale durante el tiempo de gracia; después hay que
            calcularlo de nuevo.
          </p>
        </form>
      )}
    </section>
  );
}
