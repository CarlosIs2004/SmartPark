import { useState } from 'react';
import { Campo, Nota } from '../comun/Piezas';
import { aHora, cuentaRegresiva } from '../comun/formato';
import { useAhora } from '../comun/hooks';
import { largo, mover, rutaHasta, type Punto } from '../mapa/geometria';
import { Plano } from '../mapa/Plano';
import { Flechas } from './Flechas';
import type { PropsEstancia } from './PaginaEstancia';

/** P-03: the vehicle is parked; walking route back to it (RF-14). */
export function Estacionado({ estancia, mapa }: PropsEstancia) {
  const [zona, setZona] = useState('');
  const [persona, setPersona] = useState<Punto | null>(null);
  const puesto = estancia.puesto!;
  const ruta = persona ? rutaHasta(persona, puesto) : undefined;
  const metros = ruta ? Math.round(largo(ruta)) : 0;

  return (
    <>
      <Pago {...{ estancia }} />
      <Plano
        mapa={mapa}
        destino={estancia.destino}
        propio={puesto.codigo}
        ruta={ruta}
        tipoRuta="pie"
        persona={persona}
      />
      <section className="tarjeta pila">
        <h2>Volver a mi vehículo</h2>
        <Campo etiqueta="¿Dónde está ahora?">
          {(id) => (
            <select
              id={id}
              value={zona}
              onChange={(e) => {
                const z = mapa.zonas.find((x) => x.id_zona === e.target.value);
                setZona(e.target.value);
                setPersona(z ? { x: z.coord_x, y: z.coord_y } : null);
              }}
            >
              <option value="">Elija una zona</option>
              {mapa.zonas.map((z) => (
                <option key={z.id_zona} value={z.id_zona}>
                  {z.nombre}
                </option>
              ))}
            </select>
          )}
        </Campo>
        {persona && (
          <>
            <Nota
              tono={metros <= 5 ? 'verde' : 'azul'}
              titulo={
                metros <= 5
                  ? `Llegó a su vehículo en ${puesto.codigo}`
                  : `${metros} m a pie hasta ${puesto.codigo}`
              }
            />
            <Flechas
              alMover={(dx, dy) => setPersona((p) => p && mover(p, dx, dy))}
            />
            <p className="menor centrado">
              Simulación: las flechas lo mueven por el plano.
            </p>
          </>
        )}
      </section>
    </>
  );
}

function Pago({ estancia }: Pick<PropsEstancia, 'estancia'>) {
  const ahora = useAhora();
  if (estancia.estado === 'PAGADA' && estancia.fecha_limite_salida) {
    const resta = cuentaRegresiva(estancia.fecha_limite_salida, ahora);
    return resta ? (
      <Nota tono="verde" titulo="Pago confirmado">
        Puede salir hasta las {aHora(estancia.fecha_limite_salida)} (quedan{' '}
        {resta}).
      </Nota>
    ) : (
      <Nota tono="ambar" titulo="Venció el tiempo para salir">
        Acérquese al encargado para recalcular el cobro.
      </Nota>
    );
  }
  return (
    <Nota tono="verde" titulo="Su vehículo está registrado">
      {estancia.fecha_hora_ingreso &&
        `Ingresó a las ${aHora(estancia.fecha_hora_ingreso)}. `}
      {estancia.es_mensual
        ? 'Su mensualidad cubre esta estancia.'
        : 'Pague al encargado antes de salir.'}
    </Nota>
  );
}
