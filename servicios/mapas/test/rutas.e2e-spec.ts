import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { recrearBaseDePruebas } from './base-de-pruebas';

// Same cases as web/src/base.test.ts, in metres instead of plan units (4.4 = 1 m).
const m = (unidades: number) => Math.round((unidades / 4.4) * 100) / 100;

describe('GET /rutas/:codigo', () => {
  let app: INestApplication;

  beforeAll(async () => {
    await recrearBaseDePruebas();
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication();
    await app.init();
  }, 30000);

  afterAll(async () => {
    await app?.close();
  });

  const ruta = (url: string) => request(app.getHttpServer()).get(url);

  it('R01 sin origen parte de la entrada y llega al lado abierto del puesto por los carriles', async () => {
    const { body } = await ruta('/rutas/B-12').expect(200);

    expect(body).toEqual({
      codigo: 'B-12',
      puntos: [
        { x: m(62), y: m(458) },
        { x: m(62), y: m(371) },
        { x: m(6), y: m(371) },
        { x: m(6), y: m(163) },
        { x: m(148.5), y: m(163) },
        { x: m(148.5), y: m(186) },
      ],
      largo_m: m(87 + 56 + 208 + 142.5 + 23),
    });
  });

  it('R02 no pasa por el pasillo si el origen ya está en el carril del puesto', async () => {
    const { body } = await ruta(
      `/rutas/B-12?x=${176 / 4.4}&y=${39 / 4.4}`,
    ).expect(200);

    expect(body.puntos).toHaveLength(4);
    expect(body.puntos[0]).toEqual({ x: m(176), y: m(39) });
    expect(body.largo_m).toBe(m(124 + 27.5 + 23));
  });

  it('R03 responde 404 si el puesto no está en el plano', async () => {
    const { body } = await ruta('/rutas/Z-99').expect(404);

    expect(body.message).toBe('Puesto no encontrado');
  });

  it('R04 rechaza un origen incompleto o no numérico', async () => {
    const solo = await ruta('/rutas/B-12?x=10').expect(400);
    expect(solo.body.message).toBe('Envíe x e y juntos');

    await ruta('/rutas/B-12?x=diez&y=5').expect(400);
  });
});
