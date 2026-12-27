Different technology per microservice. Identidad stays in NestJS, Mapas moves to Python (FastAPI), Parqueo moves to Java (Spring Boot).
Branches: mapas-fastapi, then one for Parqueo, each from desarrollo. Delivery: one PR per service; push and PR only when the user asks.
Tests: `pytest` in servicios/mapas (PostgreSQL mapas_test, port 5437); `npm run test:e2e` in servicios/parqueo until T2.

## Specs
- S1 "que cada micro tenga distintas tecnologias". Assumption: language and framework; every service keeps its own PostgreSQL database.
- S2 The HTTP contract does not change: same routes, ports, environment variables, JSON and error format, so the web and the other services stay as they are.
- S3 The current tests are the acceptance of each rewrite. An old service is replaced only when the new one passes them.
- S4 Dockerfile, CI and documents follow each service.

## Tasks
- T1 S1-S4 inline: Mapas in Python with FastAPI. status: done. Risk: item 3 (contract), checked against the NestJS build (L4)
- T2 S2,S3 inline: Parqueo tests use only HTTP and the database, green on the NestJS service. status: pending
- T3 S1-S4: Parqueo in Java with Spring Boot. status: pending. Risk: items 3 and 4 (contract, concurrency)

## Log
- L1 User (2026-12-27): "Tenemo un gran problema los microservicios deves esta en tecnologias diferentes. Comparalo con este dopcumento./home/carlosdev/Descargas/Grupo4_Taller2.1.pdf"
- L2 The PDF does not ask for it (section 8: "Evite fijar tecnologías"). User (2026-12-27): "que cada micro tenga distintas tecnologias"
- L3 User (2026-12-27): "sí, confirmo, arranca con Mapas en FastAPI". Accepted proposal: FastAPI for Mapas, Spring Boot for Parqueo, Identidad unchanged.
- L4 T1 evidence (2026-12-27): pytest 9/9, ruff clean. Old and new Mapas on the same database: 1831 requests, 5 differences, all with malformed input (texts of validation errors and of unknown routes, empty x and y now 400, repeated x now takes the last). Full Docker system: prueba-sistema.mjs all ok, Playwright @sistema 5/5. With Mapas stopped, Parqueo kept answering GET /mapa from its copy.
- L5 Next: T2. Tests that call internal code: asignacion, novedades, ocupacion and salida (timers, calcularCobro), mapa and mapas (module and client).
