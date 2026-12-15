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
- M3 S4,S5 inline: Parqueo reads the plan from Mapas with an in-memory copy; drop zona, cercania and spot coordinates from parqueo_db; Mapas test double in Parqueo tests; test that assignment keeps working after Mapas stops. status: pending
- M4 S6 inline: .github/workflows/mapas.yml; update Plan_Microservicios.md state. status: pending
- Then: Parqueo T9 (odd/tasks/parqueo.md), then web (odd/tasks/web.md).

## Log
- L1 User (2026-12-15): "y creamos primero los microservicios ahora teniendo en cuenta de que el microservicio que se está haciendo como taller aún está en pausa ese se va a continuar en clase"
- L2 User chose (2026-12-15): "Mapas primero, después T9 (recomendado)". Order becomes Mapas → Parqueo T9 → web. Identidad stays paused (class with the teacher).
