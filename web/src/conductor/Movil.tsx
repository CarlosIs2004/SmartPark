import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Nota, type Tono } from '../comun/Piezas';

export const Movil = ({
  children,
  estado,
}: {
  children: ReactNode;
  estado?: ReactNode;
}) => (
  <div className="pagina movil">
    <header className="barra">
      <Link to="/estancia" aria-label="SmartPark, mi estancia">
        <img src="/icono.svg" alt="" width="34" height="34" />
        <span className="marca">SmartPark</span>
      </Link>
      <span className="espacio" />
      {estado}
    </header>
    <main>{children}</main>
  </div>
);

/** P-13: full screen messages. */
export const Mensaje = ({
  tono,
  titulo,
  children,
  accion,
}: {
  tono: Tono;
  titulo: string;
  children?: ReactNode;
  accion?: ReactNode;
}) => (
  <Movil>
    <div className="mensaje">
      <Nota tono={tono} titulo={titulo}>
        {children}
      </Nota>
      {accion}
    </div>
  </Movil>
);
