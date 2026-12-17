import type { Mapa } from '../api/tipos';
import {
  ALTO,
  ANCHO,
  aUnidades,
  CARRILES,
  UNIDADES_POR_METRO,
  type Punto,
} from './geometria';

interface Props {
  mapa: Mapa;
  destino?: string | null;
  /** Spot of the driver, drawn over the state of the others. */
  propio?: string | null;
  elegido?: string | null;
  /** Plates by spot, only for the attendant. */
  placas?: Map<string, string>;
  ruta?: Punto[];
  tipoRuta?: 'auto' | 'pie';
  auto?: Punto | null;
  persona?: Punto | null;
  mostrarRadio?: boolean;
  alTocar?: (codigo: string) => void;
}

const NOMBRE_ESTADO = {
  DISPONIBLE: 'disponible',
  EN_RESERVA: 'en reserva',
  OCUPADO: 'ocupado',
};

export function Plano(props: Props) {
  const { mapa, destino, propio, elegido, placas, ruta, alTocar } = props;
  const objetivo = mapa.puestos.find((p) => p.codigo === (elegido ?? propio));
  return (
    <figure className="plano">
      <svg
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        aria-label="Plano del parqueadero"
        role={alTocar ? 'group' : 'img'}
      >
        <rect width={ANCHO} height={ALTO} rx="14" className="suelo" />
        {CARRILES.map((y) => (
          <rect
            key={y}
            x="14"
            y={y - 15}
            width="322"
            height="30"
            className="carril"
          />
        ))}
        <rect x="0" y="148" width="14" height="238" className="carril" />
        {mapa.zonas.map((z) => {
          const { x, y } = aUnidades({ x: z.coord_x, y: z.coord_y });
          const ancho = z.es_destino ? 102 : 136;
          const alto = z.es_destino ? 50 : 40;
          const clase = z.es_destino ? 'bloque' : 'vestibulo';
          return (
            <g
              key={z.id_zona}
              className={`${clase} ${z.nombre === destino ? 'activo' : ''}`}
            >
              <rect
                x={x - ancho / 2}
                y={y - alto / 2}
                width={ancho}
                height={alto}
                rx="9"
              />
              <text x={x} y={y + 5} fontSize="13">
                {z.nombre}
              </text>
            </g>
          );
        })}
        <g className="acceso">
          <rect x="14" y="398" width="96" height="36" rx="8" />
          <text x="62" y="421" fontSize="13">
            Entrada
          </text>
        </g>
        {mapa.puestos.map((p) => {
          const { x, y } = aUnidades({ x: p.coord_x, y: p.coord_y });
          const placa = placas?.get(p.codigo);
          const tocable =
            alTocar && (p.estado === 'DISPONIBLE' || p.codigo === propio);
          const clases = [
            'puesto',
            p.estado,
            p.codigo === propio && 'propio',
            p.codigo === elegido && 'elegido',
            placa && 'con-placa',
            tocable && 'tocable',
          ];
          return (
            <g
              key={p.codigo}
              className={clases.filter(Boolean).join(' ')}
              data-puesto={p.codigo}
              {...(tocable && {
                role: 'button',
                tabIndex: 0,
                'aria-label': `Puesto ${p.codigo}, ${p.codigo === propio ? 'el asignado' : NOMBRE_ESTADO[p.estado]}`,
                'aria-pressed': p.codigo === elegido,
                onClick: () => alTocar(p.codigo),
                onKeyDown: (e: React.KeyboardEvent) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  alTocar(p.codigo);
                },
              })}
            >
              <rect x={x - 24.5} y={y - 29} width="49" height="58" rx="6" />
              <text x={x} y={y + (placa ? -2 : 4)} fontSize="12">
                {p.codigo}
              </text>
              {placa && (
                <text x={x} y={y + 14} fontSize="8.5">
                  {placa}
                </text>
              )}
            </g>
          );
        })}
        {objetivo && props.mostrarRadio && (
          <circle
            className="radio"
            cx={objetivo.coord_x * UNIDADES_POR_METRO}
            cy={objetivo.coord_y * UNIDADES_POR_METRO}
            r={objetivo.radio_validacion_m * UNIDADES_POR_METRO}
          />
        )}
        {ruta && (
          <polyline
            className={`ruta ${props.tipoRuta ?? 'auto'}`}
            points={ruta.map((p) => `${p.x},${p.y}`).join(' ')}
          />
        )}
        {props.auto && <Auto en={aUnidades(props.auto)} />}
        {props.persona && <Persona en={aUnidades(props.persona)} />}
      </svg>
      <figcaption>
        <span className="DISPONIBLE">Disponible</span>
        <span className="EN_RESERVA">En reserva</span>
        <span className="OCUPADO">Ocupado</span>
        {propio && <span className="propio">Su puesto</span>}
      </figcaption>
    </figure>
  );
}

const Auto = ({ en }: { en: Punto }) => (
  <g className="auto" transform={`translate(${en.x} ${en.y})`}>
    <rect x="-17" y="-10" width="34" height="20" rx="5" />
    <text y="3.5" fontSize="9">
      AUTO
    </text>
  </g>
);

const Persona = ({ en }: { en: Punto }) => (
  <circle className="persona" cx={en.x} cy={en.y} r="9" />
);
