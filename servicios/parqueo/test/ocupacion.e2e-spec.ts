import { OcupacionService } from '../src/estancias/ocupacion.service';
import { AppDePruebas, ID_ENCARGADO } from './app-de-pruebas';

type Punto = { x: number; y: number };

describe('Confirmación de ocupación', () => {
  let t: AppDePruebas;
  let bloqueB: string;
  const puntos: Record<string, Punto> = {};

  beforeAll(async () => {
    t = await AppDePruebas.crear();
    [{ id_zona: bloqueB }] = await t.db.query(
      `SELECT id_zona FROM zona WHERE nombre = 'Bloque B'`,
    );
    for (const p of await t.db.query(
      'SELECT codigo, coord_x, coord_y FROM puesto',
    )) {
      puntos[p.codigo] = { x: Number(p.coord_x), y: Number(p.coord_y) };
    }
  }, 30000);
  beforeEach(() => t.limpiar());
  afterAll(() => t?.cerrar());

  /** Driver already inside, with a spot reserved for Bloque B (B-12 first). */
  const dentro = async (placa = 'DEM-1234') => {
    const c = await t.ingresarConQr(placa);
    const { body } = await t
      .conductor('post', '/conductor/destino', c.token, { id_zona: bloqueB })
      .expect(200);
    await t
      .encargado('post', '/simulacion/talanquera-entrada', {
        id_estancia: c.id,
      })
      .expect(200);
    return { ...c, puesto: body.puesto.codigo as string };
  };
  const ubicar = async (
    token: string,
    p: Punto,
    precision_m = 5,
    codigo_puesto?: string,
  ) =>
    (
      await t
        .conductor('post', '/conductor/ubicacion', token, {
          ...p,
          precision_m,
          codigo_puesto,
        })
        .expect(200)
    ).body;
  const confirmar = (token: string, codigo_puesto?: string) =>
    t.conductor('post', '/conductor/ocupacion', token, { codigo_puesto });
  const manual = (id: string, codigo_puesto: string) =>
    t.encargado('post', `/encargado/estancias/${id}/ocupacion`, {
      codigo_puesto,
    });
  const incidencias = async () =>
    (await t.encargado('get', '/encargado/incidencias').expect(200)).body;
  const quieto = (id: string, segundos: number) =>
    t.db.query(
      `UPDATE ubicacion_temporal SET estable_desde = now() - make_interval(secs => $2) WHERE id_estancia = $1`,
      [id, segundos],
    );
  const vencer = (id: string) =>
    t.db.query(
      `UPDATE estancia SET fecha_limite_confirmacion = now() - interval '1 second' WHERE id_estancia = $1`,
      [id],
    );
  const fila = async (id: string) =>
    (
      await t.db.query('SELECT * FROM estancia WHERE id_estancia = $1', [id])
    )[0];
  const estadoPuesto = async (codigo: string) =>
    (
      await t.db.query('SELECT estado FROM puesto WHERE codigo = $1', [codigo])
    )[0].estado;
  const estacionar = async (
    c: { id: string; token: string },
    codigo: string,
  ) => {
    await ubicar(c.token, puntos[codigo]);
    await quieto(c.id, 61);
    return ubicar(c.token, puntos[codigo], 5, codigo);
  };

  it('O01 dentro del radio y 60 s quieto, «Estacioné aquí» deja el puesto «Ocupado» (RF-16, CP-10)', async () => {
    const c = await dentro();
    expect(await ubicar(c.token, puntos['B-12'])).toMatchObject({
      puede_confirmar: false,
      motivo: 'EN_MOVIMIENTO',
    });
    await confirmar(c.token).expect(409);
    await quieto(c.id, 61);
    expect(await ubicar(c.token, puntos['B-12'])).toMatchObject({
      puede_confirmar: true,
      motivo: null,
      distancia_m: 0,
    });

    const { body } = await confirmar(c.token).expect(200);

    expect(body).toMatchObject({
      estado: 'ACTIVA',
      ocupacion: 'CONFIRMADA',
      puesto: { codigo: 'B-12', estado: 'OCUPADO' },
    });
    const confirmaciones = await t.db.query(
      'SELECT * FROM confirmacion_ocupacion',
    );
    expect(confirmaciones).toHaveLength(1);
    expect(confirmaciones[0]).toMatchObject({
      metodo: 'UBICACION',
      precision_m: '5.00',
      dentro_radio: true,
    });
    const auditoria = await t.db.query(
      `SELECT * FROM registro_auditoria WHERE accion = 'CONFIRMACION_OCUPACION'`,
    );
    expect(auditoria).toHaveLength(1);
    await confirmar(c.token).expect(409);
  });

  it('O02 no se puede confirmar antes de los 60 segundos', async () => {
    const c = await dentro();
    await ubicar(c.token, puntos['B-12']);
    await quieto(c.id, 55);

    const { body } = await confirmar(c.token).expect(409);

    expect(body.codigo).toBe('EN_MOVIMIENTO');
    expect(await estadoPuesto('B-12')).toBe('EN_RESERVA');
  });

  it.each([
    [9.9, true],
    [10.1, false],
  ])(
    'O03 a %s m del puesto: se puede confirmar = %s',
    async (metros, puede) => {
      const c = await dentro();
      const p = { x: puntos['B-12'].x, y: puntos['B-12'].y + metros };
      await ubicar(c.token, p);
      await quieto(c.id, 61);

      expect((await ubicar(c.token, p)).puede_confirmar).toBe(puede);
      const { body } = await confirmar(c.token).expect(puede ? 200 : 409);
      if (!puede) expect(body.codigo).toBe('FUERA_DEL_RADIO');
    },
  );

  it.each([
    [10, true],
    [10.5, false],
  ])(
    'O04 con precisión de %s m: se puede confirmar = %s (RN-04)',
    async (precision, puede) => {
      const c = await dentro();
      await ubicar(c.token, puntos['B-12']);
      await quieto(c.id, 61);

      expect(
        (await ubicar(c.token, puntos['B-12'], precision)).puede_confirmar,
      ).toBe(puede);
      const { body } = await confirmar(c.token).expect(puede ? 200 : 409);
      if (!puede) expect(body.codigo).toBe('PRECISION_INSUFICIENTE');
    },
  );

  it.each([
    [4.9, true],
    [5.1, false],
  ])(
    'O05 un desplazamiento de %s m conserva el minuto quieto = %s',
    async (metros, conserva) => {
      const c = await dentro();
      await ubicar(c.token, puntos['B-12']);
      await quieto(c.id, 61);

      const r = await ubicar(c.token, {
        x: puntos['B-12'].x + metros,
        y: puntos['B-12'].y,
      });

      expect(r.puede_confirmar).toBe(conserva);
      expect(r.motivo).toBe(conserva ? null : 'EN_MOVIMIENTO');
    },
  );

  it('O06 tolera un corte breve de señal, pero uno largo reinicia el minuto (RN-12)', async () => {
    const c = await dentro();
    const cortar = (s: number) =>
      t.db.query(
        `UPDATE ubicacion_temporal SET ultima_lectura = now() - make_interval(secs => $2) WHERE id_estancia = $1`,
        [c.id, s],
      );
    await ubicar(c.token, puntos['B-12']);
    await quieto(c.id, 61);
    await cortar(15);
    expect((await ubicar(c.token, puntos['B-12'])).puede_confirmar).toBe(true);
    await cortar(30);
    expect((await confirmar(c.token).expect(409)).body.codigo).toBe(
      'SIN_UBICACION',
    );
    expect((await ubicar(c.token, puntos['B-12'])).motivo).toBe(
      'EN_MOVIMIENTO',
    );
  });

  it('O07 no guarda el recorrido y borra la ubicación al confirmar (RNF-10)', async () => {
    const c = await dentro();
    for (let i = 0; i < 4; i++) await ubicar(c.token, { x: i * 8, y: 90 });
    expect(await t.db.query('SELECT * FROM ubicacion_temporal')).toHaveLength(
      1,
    );
    await estacionar(c, 'B-12');
    await confirmar(c.token).expect(200);
    expect(await t.db.query('SELECT * FROM ubicacion_temporal')).toHaveLength(
      0,
    );
  });

  it('O08 al confirmar en otro puesto libre, la estancia cambia y el original se libera (RF-18, CP-11)', async () => {
    const c = await dentro();
    expect(await estacionar(c, 'B-13')).toMatchObject({
      puede_confirmar: true,
    });
    expect((await confirmar(c.token).expect(409)).body.codigo).toBe(
      'FUERA_DEL_RADIO',
    );

    const { body } = await confirmar(c.token, 'B-13').expect(200);

    expect(body.puesto).toMatchObject({ codigo: 'B-13', estado: 'OCUPADO' });
    expect(await estadoPuesto('B-12')).toBe('DISPONIBLE');
    const otro = await dentro('DEM-2222');
    expect(otro.puesto).toBe('B-12');
  });

  it('O09 marcar un puesto de otra estancia se rechaza y alerta una sola vez al encargado (RF-18, CP-11)', async () => {
    const a = await dentro('DEM-1111');
    const b = await dentro('DEM-2222');
    expect([a.puesto, b.puesto]).toEqual(['B-12', 'B-13']);
    await estacionar(b, 'B-12');

    const { body } = await confirmar(b.token, 'B-12').expect(409);
    await confirmar(b.token, 'B-12').expect(409);

    expect(body.codigo).toBe('PUESTO_NO_DISPONIBLE');
    expect(await fila(b.id)).toMatchObject({
      ocupacion: 'PENDIENTE',
      id_puesto_ocupado: null,
    });
    expect([await estadoPuesto('B-12'), await estadoPuesto('B-13')]).toEqual([
      'EN_RESERVA',
      'EN_RESERVA',
    ]);
    expect(await incidencias()).toEqual([
      expect.objectContaining({
        tipo: 'PUESTO_NO_DISPONIBLE',
        placa: 'DEM-2222',
        puesto: 'B-12',
      }),
    ]);
  });

  it('O10 ocho conductores que confirman a la vez el mismo puesto libre: solo uno lo ocupa', async () => {
    const conductores = [];
    for (let i = 0; i < 8; i++) {
      const c = await dentro(`DEM-200${i}`);
      await estacionar(c, 'C-01');
      conductores.push(c);
    }

    await t.abrirConexiones();
    const r = await Promise.all(
      conductores.map((c) => confirmar(c.token, 'C-01')),
    );

    expect(r.map((x) => x.status).sort((x, y) => x - y)).toEqual([
      200,
      ...Array(7).fill(409),
    ]);
    const [{ total }] = await t.db.query(
      `SELECT count(*)::int total FROM estancia WHERE ocupacion = 'CONFIRMADA'`,
    );
    expect(total).toBe(1);
  });

  it('O11 sin confirmar a tiempo, el puesto se libera y se alerta al encargado (RF-17, CP-10)', async () => {
    const c = await dentro();
    await ubicar(c.token, puntos['B-12']);
    const aTiempo = await dentro('DEM-2222');
    await vencer(c.id);

    await t.app.get(OcupacionService).liberarNoConfirmadas();
    await t.app.get(OcupacionService).liberarNoConfirmadas();

    expect(await fila(c.id)).toMatchObject({
      estado: 'ACTIVA',
      ocupacion: 'NO_CONFIRMADA',
    });
    expect(await estadoPuesto('B-12')).toBe('DISPONIBLE');
    expect(await incidencias()).toEqual([
      expect.objectContaining({
        tipo: 'OCUPACION_NO_CONFIRMADA',
        placa: 'DEM-1234',
        puesto: 'B-12',
        id_estancia: c.id,
      }),
    ]);
    expect(await t.db.query('SELECT * FROM ubicacion_temporal')).toHaveLength(
      0,
    );
    expect((await fila(aTiempo.id)).ocupacion).toBe('PENDIENTE');
    const { body } = await t
      .conductor('get', '/conductor/estancia', c.token)
      .expect(200);
    expect(body).toMatchObject({ ocupacion: 'NO_CONFIRMADA', puesto: null });
    await confirmar(c.token).expect(409);
    expect((await dentro('DEM-3333')).puesto).toBe('B-12');
  });

  it('O12 vencido el tiempo no se confirma aunque el temporizador no haya corrido', async () => {
    const c = await dentro();
    await estacionar(c, 'B-12');
    await vencer(c.id);

    await confirmar(c.token).expect(409);

    expect((await fila(c.id)).ocupacion).toBe('NO_CONFIRMADA');
    expect(await estadoPuesto('B-12')).toBe('DISPONIBLE');
    expect(await incidencias()).toHaveLength(1);
  });

  it('O13 una ocupación confirmada no se libera por tiempo', async () => {
    const c = await dentro();
    await estacionar(c, 'B-12');
    await confirmar(c.token).expect(200);
    await vencer(c.id);

    await t.app.get(OcupacionService).liberarNoConfirmadas();

    expect((await fila(c.id)).ocupacion).toBe('CONFIRMADA');
    expect(await estadoPuesto('B-12')).toBe('OCUPADO');
  });

  it('O14 el encargado registra el puesto real y la alerta queda resuelta (RN-01, RNF-09)', async () => {
    const c = await dentro();
    await vencer(c.id);
    await t.app.get(OcupacionService).liberarNoConfirmadas();

    const { body } = await manual(c.id, 'C-03').expect(200);

    expect(body).toMatchObject({
      ocupacion: 'CONFIRMADA',
      puesto: { codigo: 'C-03', estado: 'OCUPADO' },
    });
    expect(await incidencias()).toEqual([]);
    const [registro] = await t.db.query(
      `SELECT * FROM registro_auditoria WHERE accion = 'CONFIRMACION_MANUAL'`,
    );
    expect(registro).toMatchObject({
      id_usuario: ID_ENCARGADO,
      origen: 'ENCARGADO',
      id_afectado: c.id,
    });
    const [confirmacion] = await t.db.query(
      'SELECT * FROM confirmacion_ocupacion',
    );
    expect(confirmacion).toMatchObject({
      metodo: 'MANUAL',
      precision_m: null,
      dentro_radio: null,
    });
  });

  it('O15 sin GPS, el encargado confirma el puesto reservado o corrige uno ya confirmado (RN-04)', async () => {
    const c = await dentro();
    await manual(c.id, 'B-12').expect(200);
    expect(await estadoPuesto('B-12')).toBe('OCUPADO');

    await manual(c.id, 'B-14').expect(200);

    expect([await estadoPuesto('B-12'), await estadoPuesto('B-14')]).toEqual([
      'DISPONIBLE',
      'OCUPADO',
    ]);
    const otro = await dentro('DEM-2222');
    await manual(otro.id, 'B-14').expect(409);
    expect(await estadoPuesto(otro.puesto)).toBe('EN_RESERVA');
  });

  it('O16 rechaza estancias que no están dentro, puestos inexistentes y datos inválidos', async () => {
    const fuera = await t.ingresarConQr('DEM-9999');
    await t
      .conductor('post', '/conductor/ubicacion', fuera.token, {
        x: 1,
        y: 1,
        precision_m: 5,
      })
      .expect(409);
    await confirmar(fuera.token).expect(409);
    await manual(fuera.id, 'B-12').expect(409);
    const c = await dentro();
    await manual(c.id, 'Z-99').expect(404);
    await confirmar(c.token, 'Z-99').expect(404);
    await t
      .conductor('post', '/conductor/ubicacion', c.token, {
        x: 'a',
        y: 1,
        precision_m: 5,
      })
      .expect(400);
    await t
      .conductor('post', '/conductor/ubicacion', c.token, {
        x: 1,
        y: 1,
        precision_m: -1,
      })
      .expect(400);
  });

  it('O17 las rutas exigen su propio acceso (RNF-03, RNF-04)', async () => {
    const c = await dentro();
    await t.http().post('/conductor/ubicacion').expect(401);
    await t.http().post('/conductor/ocupacion').expect(401);
    await t.conductor('get', '/encargado/incidencias', c.token).expect(401);
    await t
      .encargado('get', '/encargado/incidencias', undefined, 'mensual')
      .expect(403);
    await t
      .encargado(
        'post',
        `/encargado/estancias/${c.id}/ocupacion`,
        { codigo_puesto: 'B-12' },
        'mensual',
      )
      .expect(403);
  });
});
