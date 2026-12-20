import { useId, type ReactNode } from 'react';

export type Tono = 'verde' | 'ambar' | 'rojo' | 'azul' | 'gris';

export const Etiqueta = ({
  tono,
  children,
}: {
  tono: Tono;
  children: ReactNode;
}) => <span className={`etiqueta ${tono}`}>{children}</span>;

export const Nota = ({
  tono,
  titulo,
  children,
}: {
  tono: Tono;
  titulo?: string;
  children?: ReactNode;
}) => (
  <div className={`nota ${tono}`}>
    {titulo && <b>{titulo}</b>}
    {children && <div>{children}</div>}
  </div>
);

export const Barra = ({
  titulo,
  children,
}: {
  titulo?: string;
  children?: ReactNode;
}) => (
  <header className="barra">
    <img src="/icono.svg" alt="" width="34" height="34" />
    <span className="marca">SmartPark</span>
    {titulo && <span className="barra-titulo">{titulo}</span>}
    <span className="espacio" />
    {children}
  </header>
);

/** Label tied to its control, whatever the control is. */
export function Campo({
  etiqueta,
  children,
}: {
  etiqueta: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {children(id)}
    </div>
  );
}

export const Dato = ({
  nombre,
  children,
}: {
  nombre: string;
  children: ReactNode;
}) => (
  <div className="dato">
    <dt>{nombre}</dt>
    <dd>{children}</dd>
  </div>
);
