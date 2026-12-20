Mapas microservice (servicios/mapas): third SmartPark microservice, NestJS + own PostgreSQL database mapas_db. Extracts the plan, the nearest order and the routes out of Parqueo and web/.
Branch: desarrollo, commit per task, no PR yet. Source plan: Documents/Plan_Microservicios.md, sections 2 and 5. Do not edit taller_cicd. web/ is paused: do not change it.
Tests: `npm run test:e2e` in servicios/mapas (PostgreSQL mapas_test, port 5437) and in servicios/parqueo (must stay green).

## Specs
- S1 Own base: "Cada servicio accede solo a su propia base." servicios/mapas is an independent NestJS project with mapas_db (API 3002, PostgreSQL 5437). Tables from the plan: "`zona`, `ubicacion_puesto` y `cercania`". Same plan data as Parqueo today: zones Bloque A, Bloque B, Bloque C and Vestíbulo, 18 spots A-01..A-06, B-10..B-15, C-01..C-06, same coordinates and the same nearest order.
- S2 Plan endpoint: Mapas returns zones, spot locations and the nearest order. "Mapas no conoce estados, placas ni estancias." "Parqueo y Mapas identifican cada puesto por su código (por ejemplo, `B-12`), porque los `id` se generan por separado en cada base."
- S3 Routes: "Rutas calculadas en `web/src/mapa/plano.ts`" → "Las calcula Mapas y la web las dibuja". Same result as rutaHasta and largo in web/src/mapa/plano.ts (RF-07, RF-14). The web keeps its own copy until it is resumed.
- S4 Parqueo consumes Mapas: "`puesto` con estado, radio y coordenadas" → "En Parqueo conserva código, estado y radio de validación, que es un valor configurable". "`estancia.id_zona_destino` con clave foránea" → "Guarda el `id` de la zona, sin clave foránea". "`MapaService` consulta la base de Parqueo" → "Consulta a Mapas y guarda la copia en memoria". "`GET /mapa` de Parqueo" → "Se mantiene: une el plano de Mapas con los estados, y la web no cambia".
- S5 Acceptance: "Se acepta cuando las pruebas actuales de Parqueo siguen pasando, la asignación elige los mismos puestos y Parqueo asigna aunque Mapas se detenga después de cargar el plano." Rule 7: "Si Mapas deja de responder, sigue asignando puestos con esa copia."
- S6 CI: "agregar el CI de Mapas".

## Tasks
- M1 S1,S2 inline: servicios/mapas project, database, seed, GET /plano with e2e tests, README. status: done (RED 5 failing, GREEN 5/5, lint and build ok). Risk: none. .env.example not written: the safety policy blocks .env* paths, the user creates it (DB_HOST=127.0.0.1, DB_PORT=5437, DB_USER=mapas, DB_PASSWORD, DB_NAME=mapas_db, PORT=3002)
- M2 S3 inline: route endpoint in Mapas, ported from web/src/mapa/plano.ts with its cases. status: done (RED 4 failing, GREEN 9/9, lint and build ok). GET /rutas/:codigo?x=&y= in metres; web keeps its copy until resumed. Risk: none
- M3 S4,S5 inline: Parqueo reads the plan from Mapas with an in-memory copy; drop zona, cercania and spot coordinates from parqueo_db; Mapas test double in Parqueo tests; test that assignment keeps working after Mapas stops. status: pending (next). Risk: item 3 (GET /mapa contract kept) and resilience (network dependency); run the full Parqueo suite five times as in T3-T8.
  Plan, step by step (evidence from the 2026-12-15 exploration):
  1. Test double first (RED): test/app-de-pruebas.ts gets crearMapas() like crearIdentidad() (node:http on port 0) serving GET /plano with the same body Mapas returns (4 zones, 18 spots, cercania by code); set process.env.MAPAS_URL before the dynamic AppModule import. test/mapa.e2e-spec.ts builds its own module: move it to AppDePruebas. Add a helper idZona(nombre) and coordenadas(codigo) read from the double, and replace every `SELECT id_zona FROM zona WHERE nombre=...` (asignacion:10, panel:18, salida:11 and the rest) and `SELECT coord_x, coord_y FROM puesto` (ocupacion:17, novedades:169). New test: stop the double after startup and assign a spot (S5); and GET /mapa answers 503 «Mapas no disponible» only when no copy was ever loaded.
  2. src/mapa/cliente-mapas.ts: fetch `${MAPAS_URL ?? 'http://127.0.0.1:3002'}/plano` with AbortSignal.timeout(3000), same style as src/acceso/identidad.ts. MapaService keeps the last good copy in memory; load on module init (do not fail startup if Mapas is down) and refresh on each call that needs it, falling back to the copy.
  3. MapaService: puestosPorCercania(id_zona) maps cercania codes to Parqueo id_puesto through puesto.codigo; obtener() joins the plan (zone name, coordinates) with Parqueo states by codigo, same JSON as today (M01, M02 must not change). New coordenadas(codigo) for estancias/ubicacion.ts:17-18,72-73 and estancias.service.ts:142-170 (destino name from the copy, puesto coords from the copy). radio and fijarRadio stay on puesto.
  4. Entities: remove Zona and Cercania from Parqueo, drop puesto.zona relation and coord_x/coord_y, drop estancia.destino relation (estancias.service.ts uses destino?.nombre).
  5. SQL: new database/10_mapas_externo.sql: DROP FK of estancia.id_zona_destino, DROP TABLE cercania, ALTER puesto DROP id_zona, coord_x, coord_y, DROP TABLE zona. Keep 01-09 untouched (history). Dev DB: docker compose down -v. Split nothing else: tarifa stays in 04.
  6. README (MAPAS_URL, Mapas needed at startup or the copy) and parqueo.yml: no Mapas service needed in CI because tests use the double.
  Acceptance: the 114 existing Parqueo tests pass with the same spot choices (asignacion:39-60 B→B-12/B-13, A→A-01/A-02, C→A-05/A-06), plus the new ones.
- M4 S6 inline: .github/workflows/mapas.yml; update Plan_Microservicios.md state. status: done locally (same steps as the job: npm ci, lint, build, e2e 9/9 with DB_* env). Not run on GitHub yet: commits are not pushed. Risk: item 5 (CI)
- Then: Parqueo T9 entry and exit images RF-02, RF-11 (odd/tasks/parqueo.md), then web (odd/tasks/web.md: W2 router and styles first), where the web switches to GET /rutas of Mapas through Parqueo or the gateway.
- Pending for the user: create servicios/mapas/.env from the values in M1 (the agent cannot write .env* files).

## Resume
Prompt: "Retomá odd/tasks/mapas.md: seguí con M3 según su plan paso a paso." Local test DB: `docker run -d --rm --name mapas-test-pg -e POSTGRES_USER=mapas -e POSTGRES_PASSWORD=<pwd> -e POSTGRES_DB=mapas_test -p 127.0.0.1:5437:5432 postgres:17`, then `DB_PASSWORD=<pwd> npm run test:e2e` in servicios/mapas. Parqueo needs its own on 5436 (user parqueo, db parqueo_test).

## Log
- L1 User (2026-12-15): "y creamos primero los microservicios ahora teniendo en cuenta de que el microservicio que se está haciendo como taller aún está en pausa ese se va a continuar en clase"
- L2 User chose (2026-12-15): "Mapas primero, después T9 (recomendado)". Order becomes Mapas → Parqueo T9 → web. Identidad stays paused (class with the teacher).
- L3 User (2026-12-15): "haz lo mejor que puedas luego de eso solamente crea el plan para poder hacerlos pronte y cierra todo y apaga compu cuando acabes todo". Done M1, M2, M4 this session; M3 left planned step by step.
