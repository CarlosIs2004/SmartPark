Parqueo microservice (servicios/parqueo): second SmartPark microservice, NestJS + own PostgreSQL database parqueo_db.
Branch: desarrollo, commits per task, no PR yet. Delivery strategy: ask-on-risk. Source plan: Documents/Plan_Microservicios.md.
Tests: `npm run test:e2e` (HTTP + PostgreSQL parqueo_test) in servicios/parqueo. Do not edit taller_cicd.

## Specs
- S1 Base: "Cada servicio accede solo a su propia base." Independent NestJS project and database, no dependency on taller_cicd.
- S2 Map: spot states «Disponible», «En reserva» and «Ocupado» (H-02). Plan and coordinates from Documents/SmartPark_prototipo_navegable.html: 18 spots (A-01..A-06, B-10..B-15, C-01..C-06), zones Bloque A, Bloque B, Bloque C and Vestíbulo; 4.4 px = 1 m. Assumption: each spot belongs to the block with its letter.
- S3 Entry: RF-01, RF-02, RF-03, RF-20: simulated plate reading, correction, QR that carries no plate.
- S4 Assignment: RF-05 "puesto «Disponible» está más cerca del bloque de destino"; tie: "asignar el de menor número de puesto"; RF-06 «Parqueadero lleno»; CP-02 two simultaneous requests for one spot; RF-08 entry; RN-05 «Reserva cancelada» after 5 minutes.
- S5 Occupation: RF-16, RF-17, RF-18, RN-01 to RN-04, RN-12.
- S6 Payment and exit: RF-09 to RF-12, RN-07, RN-08.
- S7 Attendant access: validate with Identidad GET /auth/perfil.
- S8 Monthly passes: RF-21, RF-22, RN-11. Incidents: RF-23. Audit: RNF-09.

## Tasks
- T1 S1,S2 inline: project, database, plan seed, GET /mapa. status: done (RED 3 x 404, GREEN 4/4, build and lint ok). Risk: none
- T2 S3,S7 inline: plate reading, correction, QR session, attendant guard through Identidad, audit of entry events. status: done (RED 15 failing, GREEN 19/19). Risk: item 2 (access guards), covered by E07, E13, E15
- T3 S4 inline: assignment, gate entry and reservation expiry. status: done (RED 13 failing, GREEN 32/32 five times; without the lock A04 fails). Risk: item 4 (concurrency); independent verification due at feature end
- T4 inline: CI workflow for servicios/parqueo. status: done (.github/workflows/parqueo.yml: lint, build and e2e with PostgreSQL 17). Risk: item 5 (CI)
- T5 S5 inline: occupation, spot change, timeout, alerts, manual confirmation. status: done (RED 20 failing, GREEN 52/52 five times). Risk: item 4 (concurrency); independent verification due at feature end
- T6 S6 inline: payment, grace period, exit reading, manual exit. status: done (RED 21 failing, GREEN 73/73 four times; without the row lock S06 fails). Risk: item 4 (concurrency) and 2 (exit authorization); independent verification due at feature end
- T7a S8 inline: monthly passes, charge after expiry. status: done (09a71d7, RED 9 failing, then RED 500 on renewal before payment; GREEN 83/83). Risk: item 3 (shared payment and exit rules)
- T7b S8 inline: driver reports, review, resolution, spot change RN-03, held spot RN-04 and RN-12. status: done (RED 14 failing, GREEN 98/98 four times). Risk: item 4 (concurrency)
- T8 inline: settings, RN-09 assignment from the panel, RN-10 contingency. status: done (RED 11 failing, GREEN 109/109 four times; without the table lock C04 fails). Risk: item 4 (concurrency)
- T9 entry and exit images (RF-02, RF-11). status: done in odd/tasks/imagenes-camara.md. The RF-14 route left this task: it is in web/ now and goes to Mapas later

## Log
- L1 User (2026-12-13): "Crea el tag, pero no vamos a avanzar en esta parte del proyecto porque tengo que ir haciendo con la ingeniera. Vamos con otra parte, con otro microservicio."
- L2 User, same day: "ya necesito acabar lo más pronto posible todo. Pero vamos paso a paso." and "No, deja todo en desarrollo aún."
- L3 Finding: the prototype's NEAR order is hand-written; neither Euclidean nor Manhattan distance over its coordinates reproduces it (Bloque B gives A-03, the documented scenario expects B-12). Needs a decision before T3.
- L4 .env files are blocked for the agent; the user creates servicios/parqueo/.env from .env.example. Local runs by the agent pass `.env.example` values explicitly.
- L5 User accepted the prototype's nearest order: "Si úsalo".
- L6 Decisions in T2: EN_ESPERA state added for plates waiting for the attendant; Estancia.id_vehiculo is null only there or when cancelled. S7 guard moved from T7 to T2 so no attendant route is ever public. Plates accepted as ABC-123 or ABC-1234; motorcycle plates are not recognised. Image upload for the simulated camera (RF-01 "texto o imagen") is still pending.
- L7 T3 checked with both real services running: LECTOR gets 403, ADMINISTRADOR operates the entrance, Bloque B gives B-12, the timer cancels an expired reservation. New table not in the DER: cercania.
- L8 User approved T5: "Vamos entonces con la confirmación de la ocupación. Enfoquémonos solo en eso." then "si".
- L9a Race tests open the connection pool first; without that they passed even with the lock removed. With it, removing the lock makes A03, A04 or O10 fail.
- L9 Decisions in T5: «ubicación no confirmada» is estancia.ocupacion, so the stay remains ACTIVA and can still be paid. Alerts use the DER table incidencia. Assumption: a signal gap up to 20 s keeps the still minute (RN-12 gives no number). Left for RF-23: the driver's «no se pudo validar la ubicación» report, which holds the spot past the time limit (RN-04, RN-12).
- L10 User approved T6: "continua" (2026-12-14), after the push of desarrollo at ae3b73d (CI 49303766006 success).
- L11 Decisions in T6: the liquidation freezes the charge time, like «detener tiempo» in the prototype, and the 15 minutes count from it. A zero difference after the grace period still has to be confirmed (monto 0). A pending incident blocks the automatic exit (RF-11) and the attendant uses the manual one. An unknown plate at the exit answers 409 PLACA_NO_IDENTIFICADA to the panel that sent the reading; no stored alert, because there is no stay to attach it to. The DER column Pago.estado is left out: only confirmed payments are stored. Comparing the entry and exit images is a check the attendant ticks; image upload does not exist yet.
- L12 User approved T7: "Continua" (2026-12-14).
- L13 Decisions in T7: a pass cannot be renewed while in force (409), so nobody pays the same days twice. The pass is taken at the entry gate; buying it while inside does not cover that stay. Parqueo checks the account with Identidad GET /auth/admin/usuarios, which returns no id_persona, so the pass keeps id_usuario and username. Card and transfer need a reference, as in the prototype; T6 payments now too. A spot reported as taken stays «Ocupado» until the report is solved or the attendant registers the other vehicle there. Solving «no se pudo validar la ubicación» without confirming the spot restarts the reservation time (assumption).
- L14 User approved T8: "continua" (2026-12-14), for settings, RN-09 and RN-10.
- L15 Decisions in T8: each settings change closes the rate in force and opens a new one; a charge already calculated keeps the rate of its cut. The radius is one value for all spots, as in the prototype. RN-09 reuses the gate and the manual confirmation instead of doing everything in one click, so the spot is confirmed once the vehicle is there. A contingency record needs a plate; vehicles without one are not covered. An old date is accepted without a limit.
- L16 User (2026-12-14): "sí, confirmo Mapas, actualiza el plan". Mapas becomes the third microservice (Documents/Plan_Microservicios.md, section 5). The spot state, its reservation and the validation radius stay here; the plan, coordinates and nearest order leave through MapaService.
