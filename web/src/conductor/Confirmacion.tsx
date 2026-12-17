import { useEffect, useRef, useState } from 'react';
import { ErrorApi } from '../api/cliente';
import type { Evaluacion } from '../api/tipos';
import { Campo, Nota } from '../comun/Piezas';
import { useAccion } from '../comun/hooks';
import {
  ENTRADA,
  masCercano,
  mover,
  rutaHasta,
  type Punto,
} from '../mapa/geometria';
import { Plano } from '../mapa/Plano';
import { Flechas } from './Flechas';
import type { PropsEstancia } from './PaginaEstancia';

const SENALES = { buena: 5, imprecisa: 25, sin: null };
type Senal = keyof typeof SENALES;

/**
 * P-02 and P-07. The vehicle moved with the arrows replaces the GPS (RE-08). The
 * service decides when the button can be pressed; this screen only shows it.
 */
export function Confirmacion({
  api,
  estancia,
  mapa,
  alCambiar,
}: PropsEstancia) {
  const asignado = estancia.puesto!.codigo;
  const [auto, setAuto] = useState<Punto>(ENTRADA);
  const [senal, setSenal] = useState<Senal>('buena');
  const [elegido, setElegido] = useState<string | null>(null);
  const { ejecutar, ocupado } = useAccion(() => {
    setElegido(null);
    void alCambiar();
  });

  // Another spot was assigned after a report (RN-03): the mark no longer applies.
  useEffect(() => setElegido(null), [asignado]);

  const objetivo = elegido ?? asignado;
  const evaluacion = useUbicacion(api, auto, SENALES[senal], objetivo);
  const puesto = mapa.puestos.find((p) => p.codigo === objetivo)!;
  const cercano = masCercano(auto, mapa.puestos);
  const enOtro =
    cercano.codigo !== objetivo &&
    cercano.estado === 'DISPONIBLE' &&
    evaluacion?.motivo === 'FUERA_DEL_RADIO' &&
    Math.hypot(auto.x - cercano.coord_x, auto.y - cercano.coord_y) <= 4;

  if (estancia.estado === 'PAGADA') {
    return (
      <Nota tono="ambar" titulo="Su pago ya está confirmado">
        Si necesita registrar su puesto, avise al encargado.
      </Nota>
    );
  }
  return (
    <>
      <Plano
        mapa={mapa}
        destino={estancia.destino}
        propio={asignado}
        elegido={elegido}
        ruta={rutaHasta(auto, puesto)}
        auto={auto}
        mostrarRadio
        alTocar={(codigo) => setElegido(codigo === asignado ? null : codigo)}
      />
      {enOtro && (
        <Nota tono="azul" titulo={`Parece que está en ${cercano.codigo}`}>
          Si se estacionó ahí, tóquelo en el plano para confirmarlo.
        </Nota>
      )}
      {elegido && (
        <Nota tono="azul" titulo={`Va a confirmar el puesto ${elegido}`}>
          <button className="enlace" onClick={() => setElegido(null)}>
            Volver a {asignado}
          </button>
        </Nota>
      )}
      <Requisitos evaluacion={evaluacion} senal={senal} />
      <button
        className="boton primario grande"
        disabled={!evaluacion?.puede_confirmar || ocupado}
        onClick={() =>
          ejecutar(async () => {
            await api.confirmar(objetivo);
            await alCambiar();
          }, `Puesto ${objetivo} confirmado.`)
        }
      >
        Estacioné aquí
      </button>
      <section className="simulacion">
        <b>Simulación de la ubicación</b>
        <p className="menor">
          El auto reemplaza el GPS del celular. Muévalo con las flechas.
        </p>
        <Flechas alMover={(dx, dy) => setAuto((p) => mover(p, dx, dy))} />
        <button
          className="boton secundario"
          onClick={() => setAuto({ x: puesto.coord_x, y: puesto.coord_y })}
        >
          Llevar el auto a {objetivo}
        </button>
        <Campo etiqueta="Señal del celular">
          {(id) => (
            <select
              id={id}
              value={senal}
              onChange={(e) => setSenal(e.target.value as Senal)}
            >
              <option value="buena">Buena (5 m)</option>
              <option value="imprecisa">Imprecisa (25 m)</option>
              <option value="sin">Sin señal o sin permiso</option>
            </select>
          )}
        </Campo>
      </section>
    </>
  );
}

function Requisitos({
  evaluacion,
  senal,
}: {
  evaluacion: Evaluacion | null;
  senal: Senal;
}) {
  if (senal !== 'buena') {
    return (
      <Nota
        tono="ambar"
        titulo={
          senal === 'sin'
            ? 'No recibimos su ubicación'
            : 'Su ubicación no es lo bastante precisa'
        }
      >
        Si ya se estacionó, envíe la novedad «No se pudo validar la ubicación».
        Le guardaremos el puesto y el encargado se acercará.
      </Nota>
    );
  }
  if (!evaluacion) return <Nota tono="gris">Buscando su ubicación…</Nota>;
  const { motivo, distancia_m, segundos_quieto, segundos_requeridos } =
    evaluacion;
  if (motivo === 'FUERA_DEL_RADIO') {
    return (
      <Nota
        tono="gris"
        titulo={`Está a ${Math.round(distancia_m ?? 0)} m de ${evaluacion.puesto}`}
      >
        Acérquese al puesto para confirmarlo.
      </Nota>
    );
  }
  const segundos = Math.min(segundos_quieto, segundos_requeridos);
  return (
    <Nota
      tono="verde"
      titulo={
        motivo
          ? `Llegó a ${evaluacion.puesto}. Manténgase quieto`
          : 'Listo: ya puede confirmar'
      }
    >
      {motivo && (
        <>
          <progress
            value={segundos}
            max={segundos_requeridos}
            aria-label="Tiempo quieto"
          />
          {segundos} de {segundos_requeridos} segundos
        </>
      )}
    </Nota>
  );
}

/** Sends the position every two seconds, one request at a time. */
function useUbicacion(
  api: PropsEstancia['api'],
  auto: Punto,
  precision_m: number | null,
  puesto: string,
) {
  const [evaluacion, setEvaluacion] = useState<Evaluacion | null>(null);
  const posicion = useRef(auto);
  posicion.current = auto;

  useEffect(() => {
    setEvaluacion(null);
    if (precision_m === null) return;
    let vigente = true;
    let reloj: number | undefined;
    const enviar = async () => {
      try {
        const nueva = await api.ubicar(
          { ...posicion.current, precision_m },
          puesto,
        );
        if (vigente) setEvaluacion(nueva);
      } catch (e) {
        // The stay changed or there is no connection: the button goes off.
        if (vigente && e instanceof ErrorApi) setEvaluacion(null);
      }
      if (vigente) reloj = window.setTimeout(enviar, 2000);
    };
    void enviar();
    return () => {
      vigente = false;
      window.clearTimeout(reloj);
    };
  }, [api, precision_m, puesto]);
  return evaluacion;
}
