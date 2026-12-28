import { identidad } from '../api/identidad';
import { useAccionEncargado } from '../comun/SesionEncargado';

export function ReenviarCodigo({ username }: { username: string }) {
  const { ejecutar, ocupado } = useAccionEncargado();
  return (
    <button
      type="button"
      className="enlace"
      disabled={ocupado}
      onClick={() =>
        ejecutar(
          () => identidad.reenviar(username),
          'Si la cuenta está pendiente, se envió un código nuevo a su correo.',
        )
      }
    >
      Reenviar código
    </button>
  );
}
