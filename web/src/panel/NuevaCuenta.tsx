import { ErrorApi } from '../api/cliente';
import { identidad } from '../api/identidad';
import { Campo } from '../comun/Piezas';
import { useAccionEncargado, useEncargado } from '../comun/SesionEncargado';

const COMUNES = [
  { nombre: 'nombres', texto: 'Nombres', max: 100 },
  { nombre: 'apellidos', texto: 'Apellidos', max: 100 },
  { nombre: 'username', texto: 'Usuario', max: 30 },
  { nombre: 'correo', texto: 'Correo', max: 150 },
];
const DEL_CONDUCTOR = [
  { nombre: 'identificacion', texto: 'Identificación (ficticia)', max: 20 },
  { nombre: 'telefono', texto: 'Teléfono (opcional)', max: 20 },
];

/** New account of an attendant (RF-24) or a monthly driver (RF-13). */
export function NuevaCuenta({
  tipo,
  alCrear,
}: {
  tipo: 'encargados' | 'conductores';
  alCrear: () => Promise<void>;
}) {
  const { token } = useEncargado();
  const { ejecutar, ocupado } = useAccionEncargado();
  const conductor = tipo === 'conductores';
  const campos = conductor ? [...COMUNES, ...DEL_CONDUCTOR] : COMUNES;

  const crear = (formulario: HTMLFormElement) => {
    const datos = Object.fromEntries(
      [...new FormData(formulario)]
        .map(([clave, valor]) => [clave, String(valor).trim()])
        .filter(([, valor]) => valor),
    );
    return ejecutar(async () => {
      const { correo_enviado } = await identidad.crearCuenta(
        token,
        tipo,
        datos,
      );
      formulario.reset();
      await alCrear();
      if (!correo_enviado) {
        throw new ErrorApi(
          503,
          'La cuenta se creó, pero no se pudo enviar el correo. Use «Reenviar código».',
        );
      }
    }, 'Cuenta creada. Su titular define la contraseña con el código que recibe por correo.');
  };

  return (
    <form
      className="tarjeta pila"
      onSubmit={(e) => {
        e.preventDefault();
        void crear(e.currentTarget);
      }}
    >
      <h2>
        {conductor
          ? 'Registrar conductor mensual'
          : 'Crear cuenta de encargado'}
      </h2>
      {campos.map(({ nombre, texto, max }) => (
        <Campo key={nombre} etiqueta={texto}>
          {(i) => (
            <input
              id={i}
              name={nombre}
              type={nombre === 'correo' ? 'email' : 'text'}
              maxLength={max}
              required={nombre !== 'telefono'}
              autoComplete="off"
              {...(nombre === 'username' && {
                autoCapitalize: 'none',
                pattern: '[a-zA-Z0-9._\\-]{4,30}',
                title: 'De 4 a 30 letras, números, puntos o guiones',
              })}
            />
          )}
        </Campo>
      ))}
      <button className="boton primario" disabled={ocupado}>
        {conductor ? 'Registrar conductor' : 'Crear cuenta'}
      </button>
      <p className="menor">
        La cuenta queda pendiente hasta que su titular define la contraseña en
        su primer ingreso. Use solo datos ficticios.
      </p>
    </form>
  );
}
