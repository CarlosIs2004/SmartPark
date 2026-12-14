/** Error answered by a service. `codigo` is stable; `message` is for people. */
export class ErrorApi extends Error {
  constructor(
    readonly estado: number,
    mensaje: string,
    readonly codigo?: string,
  ) {
    super(mensaje);
  }
}

const SIN_CONEXION = 'No hay conexión con el sistema. Intente de nuevo.';

export async function pedir<T>(
  ruta: string,
  opciones: {
    metodo?: 'GET' | 'POST' | 'PATCH';
    token?: string;
    cuerpo?: object;
  } = {},
): Promise<T> {
  const { metodo = 'GET', token, cuerpo } = opciones;
  let respuesta: Response;
  try {
    respuesta = await fetch(`/api${ruta}`, {
      method: metodo,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(cuerpo && { 'Content-Type': 'application/json' }),
      },
      body: cuerpo && JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ErrorApi(0, SIN_CONEXION);
  }
  const datos = await respuesta.json().catch(() => null);
  if (respuesta.ok) return datos as T;
  throw aErrorApi(respuesta.status, datos);
}

export function aErrorApi(
  estado: number,
  datos: { message?: string | string[]; codigo?: string } | null,
): ErrorApi {
  // Validation errors arrive as a list in English: not for the user.
  const mensaje =
    typeof datos?.message === 'string'
      ? datos.message
      : estado === 400
        ? 'Revise los datos ingresados.'
        : estado >= 500
          ? SIN_CONEXION
          : 'No se pudo completar la operación.';
  return new ErrorApi(estado, mensaje, datos?.codigo);
}

export const mensajeDe = (error: unknown) =>
  error instanceof ErrorApi ? error.message : 'Ocurrió un error inesperado.';
