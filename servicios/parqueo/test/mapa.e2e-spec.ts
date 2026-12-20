import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { recrearBaseDePruebas } from './base-de-pruebas';

describe('GET /mapa', () => {
  let app: INestApplication;
  let db: DataSource;

  beforeAll(async () => {
    await recrearBaseDePruebas();
    const modulo = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = modulo.createNestApplication();
    await app.init();
    db = app.get(DataSource);
  }, 30000);

  afterAll(async () => {
    await app?.close();
  });

  it('M01 devuelve las 4 zonas y los 18 puestos del plano, todos disponibles', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/mapa')
      .expect(200);

    expect(body.zonas.map((z: { nombre: string }) => z.nombre)).toEqual([
      'Bloque A',
      'Bloque B',
      'Bloque C',
      'Vestíbulo',
    ]);
    expect(body.puestos.map((p: { codigo: string }) => p.codigo)).toEqual([
      'A-01',
      'A-02',
      'A-03',
      'A-04',
      'A-05',
      'A-06',
      'B-10',
      'B-11',
      'B-12',
      'B-13',
      'B-14',
      'B-15',
      'C-01',
      'C-02',
      'C-03',
      'C-04',
      'C-05',
      'C-06',
    ]);
    expect(body.resumen).toEqual({ DISPONIBLE: 18, EN_RESERVA: 0, OCUPADO: 0 });
  });

  it('M02 entrega coordenadas numéricas en metros y la zona de cada puesto', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/mapa')
      .expect(200);
    const b12 = body.puestos.find(
      (p: { codigo: string }) => p.codigo === 'B-12',
    );

    expect(b12).toEqual({
      id_puesto: expect.any(String),
      codigo: 'B-12',
      zona: 'Bloque B',
      coord_x: 33.75,
      coord_y: 48.86,
      radio_validacion_m: 10,
      estado: 'DISPONIBLE',
    });
    expect(body.zonas[3]).toEqual({
      id_zona: expect.any(String),
      nombre: 'Vestíbulo',
      es_destino: false,
      coord_x: 60.91,
      coord_y: 95,
    });
  });

  it('M03 refleja los cambios de estado guardados en la base', async () => {
    await db.query(
      `UPDATE puesto SET estado = 'EN_RESERVA' WHERE codigo = 'A-01'`,
    );
    await db.query(
      `UPDATE puesto SET estado = 'OCUPADO' WHERE codigo IN ('A-02', 'C-06')`,
    );

    const { body } = await request(app.getHttpServer())
      .get('/mapa')
      .expect(200);

    expect(body.resumen).toEqual({ DISPONIBLE: 15, EN_RESERVA: 1, OCUPADO: 2 });
    expect(body.puestos[0]).toMatchObject({
      codigo: 'A-01',
      estado: 'EN_RESERVA',
    });
  });

  it('M04 la base rechaza un estado de puesto desconocido', async () => {
    await expect(
      db.query(`UPDATE puesto SET estado = 'ROTO' WHERE codigo = 'A-03'`),
    ).rejects.toThrow(/puesto_estado_check/);
  });
});
