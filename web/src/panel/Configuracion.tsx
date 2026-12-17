import { useEffect, useState } from 'react';
import { ErrorApi } from '../api/cliente';
import type { Configuracion as Valores } from '../api/tipos';
import { Campo } from '../comun/Piezas';
import {
  useAccionEncargado,
  useDelEncargado,
  useEncargado,
} from '../comun/SesionEncargado';
import { leerDinero } from '../comun/formato';

type Clave = keyof Valores;

const CAMPOS: { clave: Clave; texto: string; dinero?: boolean; min: number }[] =
  [
    {
      clave: 'valor_fraccion',
      texto: 'Tarifa por fracción (USD)',
      dinero: true,
      min: 0,
    },
    { clave: 'minutos_fraccion', texto: 'Fracción de cobro (min)', min: 1 },
    { clave: 'minutos_reserva', texto: 'Tiempo de reserva (min)', min: 1 },
    { clave: 'radio_validacion_m', texto: 'Radio de ubicación (m)', min: 1 },
    {
      clave: 'minutos_gracia',
      texto: 'Tiempo para salir tras pagar (min)',
      min: 0,
    },
    {
      clave: 'valor_mensualidad',
      texto: 'Valor de la mensualidad (USD)',
      dinero: true,
      min: 0,
    },
  ];

const aTexto = (v: Valores) =>
  Object.fromEntries(
    CAMPOS.map(({ clave, dinero }) => [
      clave,
      dinero ? v[clave].toFixed(2) : String(v[clave]),
    ]),
  ) as Record<Clave, string>;

/** Settings of the lot. Each change opens a new rate; past charges keep theirs. */
export function Configuracion() {
  const { api } = useEncargado();
  const { datos, recargar } = useDelEncargado(api.configuracion, 60000);
  const { ejecutar, ocupado } = useAccionEncargado();
  const [textos, setTextos] = useState<Record<Clave, string> | null>(null);

  useEffect(() => {
    if (datos && !textos) setTextos(aTexto(datos));
  }, [datos, textos]);

  if (!datos || !textos) return <p className="vacio-texto">Cargando…</p>;

  const guardar = () =>
    ejecutar(async () => {
      const cambios: Partial<Valores> = {};
      for (const { clave, texto, dinero, min } of CAMPOS) {
        const valor = dinero
          ? leerDinero(textos[clave])
          : /^\d+$/.test(textos[clave].trim())
            ? Number(textos[clave])
            : null;
        if (valor === null || valor < min) {
          throw new ErrorApi(
            400,
            `Revise «${texto}»: ${dinero ? 'un valor como 1,50' : `un número entero desde ${min}`}.`,
          );
        }
        if (valor !== datos[clave]) cambios[clave] = valor;
      }
      if (!Object.keys(cambios).length) return;
      const nueva = await api.configurar(cambios);
      setTextos(aTexto(nueva));
      await recargar();
    }, 'Configuración guardada.');

  return (
    <>
      <h1>Configuración</h1>
      <form
        className="tarjeta pila"
        style={{ maxWidth: 640 }}
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <div className="formulario">
          {CAMPOS.map(({ clave, texto, dinero }) => (
            <Campo key={clave} etiqueta={texto}>
              {(i) => (
                <input
                  id={i}
                  inputMode={dinero ? 'decimal' : 'numeric'}
                  value={textos[clave]}
                  onChange={(e) =>
                    setTextos((t) => t && { ...t, [clave]: e.target.value })
                  }
                  required
                />
              )}
            </Campo>
          ))}
        </div>
        <p className="menor">
          Los parámetros se cambian sin modificar el código. Un cobro ya
          calculado conserva su valor y el radio se aplica a todos los puestos.
        </p>
        <button className="boton primario" disabled={ocupado}>
          Guardar
        </button>
      </form>
    </>
  );
}
