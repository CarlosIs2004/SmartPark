import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { CONEXION } from './base-de-pruebas';

export interface Servicio {
  url: string;
  detener: () => Promise<void>;
}

/** How to start the service, from servicios/parqueo. */
const COMANDO = process.env.PARQUEO_COMANDO ?? 'java -jar target/parqueo.jar';

const puertoLibre = () =>
  new Promise<number>((listo, fallar) => {
    const sonda = createServer().once('error', fallar);
    sonda.listen(0, '127.0.0.1', () => {
      const { port } = sonda.address() as { port: number };
      sonda.close(() => listo(port));
    });
  });

/**
 * Starts Parqueo as a separate process. The tests only know its HTTP routes, its
 * environment variables and its database, whatever language it is written in.
 */
export async function iniciarServicio(
  entorno: Record<string, string>,
): Promise<Servicio> {
  const puerto = await puertoLibre();
  const [programa, ...argumentos] = COMANDO.split(' ');
  const proceso = spawn(programa, argumentos, {
    cwd: join(__dirname, '..'),
    env: {
      ...process.env,
      DB_HOST: CONEXION.host,
      DB_PORT: String(CONEXION.port),
      DB_USER: CONEXION.user,
      DB_PASSWORD: CONEXION.password,
      DB_NAME: CONEXION.database,
      ...entorno,
      PORT: String(puerto),
    },
  });
  let salida = '';
  const anotar = (texto: Buffer) =>
    (salida = (salida + texto.toString()).slice(-8000));
  proceso.stdout.on('data', anotar);
  proceso.stderr.on('data', anotar);
  let terminado = false;
  const fin = new Promise<void>((listo) => {
    const terminar = () => {
      terminado = true;
      listo();
    };
    proceso.once('exit', terminar);
    proceso.once('error', (error) => {
      anotar(Buffer.from(String(error)));
      terminar();
    });
  });

  const url = `http://127.0.0.1:${puerto}`;
  const limite = Date.now() + 45_000;
  // Any answer means it is up: this route does not exist.
  while (!(await fetch(url).catch(() => null))) {
    if (terminado || Date.now() > limite) {
      proceso.kill('SIGKILL');
      throw new Error(`Parqueo no arrancó con «${COMANDO}»:\n${salida}`);
    }
    await new Promise((listo) => setTimeout(listo, 100));
  }
  return {
    url,
    detener: async () => {
      if (!terminado) proceso.kill('SIGTERM');
      await fin;
      if (process.env.VER_REGISTROS) console.log(salida);
    },
  };
}
