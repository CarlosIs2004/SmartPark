import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { recrearBaseDePruebas } from './base-de-pruebas';

const CODIGOS = [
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
];

interface Zona {
  id_zona: string;
  nombre: string;
}

describe('GET /plano', () => {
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

  const plano = async () =>
    (await request(app.getHttpServer()).get('/plano').expect(200)).body;
  const idDe = (zonas: Zona[], nombre: string) =>
    zonas.find((z) => z.nombre === nombre)!.id_zona;

  it('P01 devuelve las 4 zonas activas y los 18 puestos ordenados', async () => {
    const body = await plano();

    expect(body.zonas.map((z: Zona) => z.nombre)).toEqual([
      'Bloque A',
      'Bloque B',
      'Bloque C',
      'Vestíbulo',
    ]);
    expect(body.puestos.map((p: { codigo: string }) => p.codigo)).toEqual(
      CODIGOS,
    );
  });

  it('P02 entrega coordenadas numéricas en metros, sin estados ni placas', async () => {
    const body = await plano();

    expect(body.puestos[8]).toEqual({
      codigo: 'B-12',
      zona: 'Bloque B',
      coord_x: 33.75,
      coord_y: 48.86,
    });
    expect(body.zonas[3]).toEqual({
      id_zona: expect.any(String),
      nombre: 'Vestíbulo',
      es_destino: false,
      coord_x: 60.91,
      coord_y: 95,
    });
  });

  it('P03 entrega el orden de cercanía de cada destino por código de puesto', async () => {
    const body = await plano();
    const bloqueB = body.cercania[idDe(body.zonas, 'Bloque B')];

    expect(bloqueB.slice(0, 3)).toEqual(['B-12', 'B-13', 'B-11']);
    expect(bloqueB).toHaveLength(18);
    expect(new Set(bloqueB)).toEqual(new Set(CODIGOS));
    expect(body.cercania[idDe(body.zonas, 'Bloque C')].slice(0, 2)).toEqual([
      'A-05',
      'A-06',
    ]);
    expect(body.cercania[idDe(body.zonas, 'Vestíbulo')]).toBeUndefined();
  });

  it('P04 omite las zonas inactivas y su cercanía', async () => {
    await db.query(
      `UPDATE zona SET estado = 'INACTIVA' WHERE nombre = 'Bloque C'`,
    );
    try {
      const body = await plano();

      expect(body.zonas.map((z: Zona) => z.nombre)).not.toContain('Bloque C');
      expect(Object.keys(body.cercania)).toHaveLength(2);
      expect(body.puestos).toHaveLength(18);
    } finally {
      await db.query(
        `UPDATE zona SET estado = 'ACTIVA' WHERE nombre = 'Bloque C'`,
      );
    }
  });

  it('P05 la base rechaza un puesto de cercanía que no existe en el plano', async () => {
    const body = await plano();
    await expect(
      db.query(
        `INSERT INTO cercania (id_zona, codigo_puesto, orden) VALUES ($1, 'Z-99', 99)`,
        [idDe(body.zonas, 'Bloque A')],
      ),
    ).rejects.toThrow(/cercania_codigo_puesto_fkey/);
  });
});
