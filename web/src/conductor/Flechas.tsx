import { useEffect, useRef } from 'react';

const PASO = 2; // metres
const DIRECCIONES = [
  { tecla: 'ArrowUp', nombre: 'Arriba', simbolo: '↑', dx: 0, dy: -PASO },
  { tecla: 'ArrowLeft', nombre: 'Izquierda', simbolo: '←', dx: -PASO, dy: 0 },
  { tecla: 'ArrowDown', nombre: 'Abajo', simbolo: '↓', dx: 0, dy: PASO },
  { tecla: 'ArrowRight', nombre: 'Derecha', simbolo: '→', dx: PASO, dy: 0 },
];

/** Arrows on the screen (press and hold) and on the keyboard. */
export function Flechas({
  alMover,
}: {
  alMover: (dx: number, dy: number) => void;
}) {
  const mover = useRef(alMover);
  mover.current = alMover;
  const reloj = useRef<number>(undefined);
  const soltar = () => window.clearInterval(reloj.current);

  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => {
      const enCampo = (e.target as HTMLElement).closest(
        'input,textarea,select',
      );
      const d = DIRECCIONES.find((x) => x.tecla === e.key);
      if (!d || enCampo) return;
      e.preventDefault();
      mover.current(d.dx, d.dy);
    };
    window.addEventListener('keydown', alPresionar);
    return () => {
      window.removeEventListener('keydown', alPresionar);
      soltar();
    };
  }, []);

  return (
    <div className="flechas" role="group" aria-label="Mover">
      {DIRECCIONES.map(({ tecla, nombre, simbolo, dx, dy }) => (
        <button
          key={tecla}
          type="button"
          className={tecla}
          aria-label={nombre}
          onPointerDown={() => {
            soltar();
            mover.current(dx, dy);
            reloj.current = window.setInterval(
              () => mover.current(dx, dy),
              120,
            );
          }}
          onPointerUp={soltar}
          onPointerLeave={soltar}
          onPointerCancel={soltar}
          onContextMenu={(e) => e.preventDefault()}
          onClick={(e) => e.detail === 0 && mover.current(dx, dy)}
        >
          {simbolo}
        </button>
      ))}
    </div>
  );
}
