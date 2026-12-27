Different technology per microservice. Identidad stays in NestJS, Mapas moves to Python (FastAPI), Parqueo moves to Java (Spring Boot).
Branches: mapas-fastapi, then one for Parqueo, each from desarrollo. Delivery: one PR per service; push and PR only when the user asks.
Tests: `pytest` in servicios/mapas (PostgreSQL mapas_test, port 5437); in servicios/parqueo, `mvn package` and then `npm test` in contrato/ (PostgreSQL parqueo_test, port 5436).

## Specs
- S1 "que cada micro tenga distintas tecnologias". Assumption: language and framework; every service keeps its own PostgreSQL database.
- S2 The HTTP contract does not change: same routes, ports, environment variables, JSON and error format, so the web and the other services stay as they are.
- S3 The current tests are the acceptance of each rewrite. An old service is replaced only when the new one passes them.
- S4 Dockerfile, CI and documents follow each service.

## Tasks
- T1 S1-S4 inline: Mapas in Python with FastAPI. status: done. Risk: item 3 (contract), checked against the NestJS build (L4)
- T2 S2,S3 inline: Parqueo tests use only HTTP and the database, green on the NestJS service. status: done, commit 4d46ca9
- T3 S1-S4 inline: Parqueo in Java with Spring Boot. status: done. Risk: items 3 and 4 (contract, concurrency)

## Log
- L1 User (2026-12-27): "Tenemo un gran problema los microservicios deves esta en tecnologias diferentes. Comparalo con este dopcumento./home/carlosdev/Descargas/Grupo4_Taller2.1.pdf"
- L2 The PDF does not ask for it (section 8: "Evite fijar tecnologías"). User (2026-12-27): "que cada micro tenga distintas tecnologias"
- L3 User (2026-12-27): "sí, confirmo, arranca con Mapas en FastAPI". Accepted proposal: FastAPI for Mapas, Spring Boot for Parqueo, Identidad unchanged.
- L4 T1 evidence (2026-12-27): pytest 9/9, ruff clean. Old and new Mapas on the same database: 1831 requests, 5 differences, all with malformed input (texts of validation errors and of unknown routes, empty x and y now 400, repeated x now takes the last). Full Docker system: prueba-sistema.mjs all ok, Playwright @sistema 5/5. With Mapas stopped, Parqueo kept answering GET /mapa from its copy.
- L5 Next: T2. Tests that call internal code: asignacion, novedades, ocupacion and salida (timers, calcularCobro), mapa and mapas (module and client).
- L6 User (2026-12-27): "sí, fusiona el #13 y sigue con Parqueo". PR #13 merged into desarrollo (66eee35).
- L7 T2 evidence (2026-12-27): the suite starts the service as a separate process; 120/120 on NestJS. The 4 cases of the fee formula (S01) moved to JUnit.
- L8 T3 evidence (2026-12-27): the same 120/120 on Spring Boot, plus 12 unit cases. Old and new on identical databases: 1031 comparisons, same final tables. Different on purpose: texts of validation errors, incomplete dates such as "2026" now 400, a body sent as text/plain now 400, routes are case-sensitive and take no trailing slash. Full Docker system: prueba-sistema.mjs all ok, Playwright @sistema 5/5, GET /mapa 200 in 3 ms with Mapas stopped.
- L9 Independent verification of T3 (2026-12-27): no concurrency or access defects (4459 concurrent requests). Fixed with tests: 406 after saving when Accept was not JSON, no body size limit, non-breaking spaces around a plate. Also fixed: quoted values in .env, and the month of a pass depended on the time zone of the server (checked in SQL for 2027-03-01T02:00Z). Contract suite now 124/124 on Java; the new cases also pass on NestJS. Accepted: lengths count UTF-16 units, dates need an ISO offset such as -05:00, 5.0 is not a whole number.
- L10 Next: push and PR to desarrollo, when the user asks.
