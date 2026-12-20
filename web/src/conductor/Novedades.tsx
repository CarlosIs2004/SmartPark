import type { ApiConductor } from '../api/parqueo';
import type { Estancia, TipoNovedad } from '../api/tipos';
import { Campo, Etiqueta } from '../comun/Piezas';
import { useAccion, useConsulta } from '../comun/hooks';
import { ESTADOS_INCIDENCIA, INCIDENCIAS, NOVEDADES } from '../comun/textos';

/** RF-23 */
export function Novedades({
  api,
  estancia,
  alCambiar,
}: {
  api: ApiConductor;
  estancia: Estancia;
  alCambiar: () => Promise<void>;
}) {
  const { datos, recargar } = useConsulta(api.novedades, 5000);
  const { ejecutar, ocupado } = useAccion(() => void alCambiar());

  const enviar = async (formulario: HTMLFormElement) => {
    const campos = new FormData(formulario);
    const listo = await ejecutar(async () => {
      await api.reportar(
        campos.get('tipo') as TipoNovedad,
        String(campos.get('observacion')).trim(),
        estancia.puesto?.codigo,
      );
      await Promise.all([recargar(), alCambiar()]);
    }, 'Novedad enviada al encargado.');
    if (listo) formulario.reset();
  };

  return (
    <details className="tarjeta novedades" open={!!datos?.length}>
      <summary>Reportar un problema con su puesto</summary>
      <form
        className="pila"
        onSubmit={(e) => {
          e.preventDefault();
          void enviar(e.currentTarget);
        }}
      >
        <Campo etiqueta="Tipo de novedad">
          {(id) => (
            <select id={id} name="tipo">
              {Object.entries(NOVEDADES).map(([valor, texto]) => (
                <option key={valor} value={valor}>
                  {texto}
                </option>
              ))}
            </select>
          )}
        </Campo>
        <Campo etiqueta="Observación">
          {(id) => (
            <textarea
              id={id}
              name="observacion"
              required
              maxLength={300}
              rows={3}
              placeholder="Escriba lo que encontró en su puesto"
            />
          )}
        </Campo>
        <button className="boton secundario" disabled={ocupado}>
          Enviar novedad
        </button>
      </form>
      {!!datos?.length && (
        <ul className="lista">
          {datos.map((n) => (
            <li key={n.id_incidencia}>
              <span>
                {INCIDENCIAS[n.tipo]} · {n.puesto}
                {n.solucion && <small>{n.solucion}</small>}
              </span>
              <Etiqueta tono={n.estado === 'RESUELTA' ? 'verde' : 'ambar'}>
                {ESTADOS_INCIDENCIA[n.estado]}
              </Etiqueta>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
