# Feature: web (SmartPark frontend)

Objective: the three screens of the prototype working on the real services. Branch: desarrollo. Delivery: ask-on-risk, push only when the user asks.
Tests: `npm test` (Vitest) and `npm run test:e2e` (Playwright, installed Chrome) in web/; `npm run test:e2e` in servicios/parqueo.

## Specs
- S1 Source: Documents/SmartPark_prototipo_navegable.html (look and flow), Documents/Grupo4_Taller2.1.md (rules). React, Vite and TypeScript in web/ (decision, no document fixes the stack). Texts in Spanish, formal «usted», as in the prototype.
- S2 Access: RNF-03 every attendant operation needs a session with Identidad; RNF-04 the driver reaches only the stay of the QR. The QR token travels in the URL fragment and is removed from the address bar.
- S3 Entrance (P-12): plate read, «Esta no es mi placa», real QR, verification, «Parqueadero lleno», gate.
- S4 Driver (P-00, P-01, P-02, P-07, P-13): destination, map and route, countdown, simulated vehicle with arrows (RE-08), «Estacioné aquí» only when the server allows it (RF-16), another spot marked on the map (RF-18), closing messages.
- S5 Driver parked (P-03): walking route from a zone (RF-14, CP-08), reports (RF-23), payment status.
- S6 Attendant (P-04, P-05, P-06, P-09, P-10): login, map with plates, alerts and reports, plate correction, provisional id, contingency, driver without phone, payment, exit, monthly passes, settings, event simulation (RF-20), action log (RNF-09).
- S7 Monthly driver (P-00, P-08): login, code verification and own pass.
- S8 RNF-07: main flows in Chrome for Android and Safari for iOS. RNF-02: map and route under 2 seconds.
- S9 Out until Identidad changes with the teacher: attendant accounts (P-11, RF-24), registration of monthly drivers only by the attendant (RF-13), role names.

## Tasks
- W1 S3,S6,S7 inline: Parqueo endpoints GET /entrada/actual, GET /encargado/auditoria, GET /cuenta/mensualidades. status: done (RED 5, GREEN 114/114). Risk: item 2 (a driver reads only own passes), covered by W04
- W2 S1,S2 inline: project, API client, sessions, plan and routes, styles. status: done (main.tsx, estilos.css, README.md)
- W3 S3 inline: entrance screen. status: done, checked in Chrome
- W4 S4,S5 inline: driver app. status: done, checked in Chrome
- W5 S6 inline: attendant panel in src/panel/. status: done (general, placas, pagos, salidas, mensuales, simulación, configuración)
- W6 S7 inline: monthly driver account, route /cuenta. status: done (src/cuenta/Cuenta.tsx)
- W7 S8 inline: end-to-end tests in the browser (web/e2e, playwright.config.ts) and CI (.github/workflows/web.yml). status: done (4/4 in Chrome against real Parqueo + e2e/identidad-simulada.mjs). Safari for iOS not checked: Playwright WebKit is not installed. Since branch pruebas-frontend, web.yml is called by pipeline.yml and @sistema tests run against the whole stack

## Log
- L1 User request, verbatim (2026-12-14): "Crea el plan ODD para hacer en front  completo y crea"
- L2 Nobody else has pushed a frontend: only the user's commits exist in the remote branches, so it is built here.
- L3 Route: inline. The user has not asked for subagents.
- L4 User request, verbatim (2026-12-14): "guardar toda la información necesaria en donde dice odd para poder continuar esta creación."
- L5 State on 2026-12-14. W1 is commit 5404ad2. The code of W2 to W4 is committed as work in progress and pushed to desarrollo with W1. `npx tsc --noEmit` is clean and the 7 unit tests in src/base.test.ts pass; nothing has run in a browser and the app does not start yet because main.tsx does not exist. The Engram mirror is pending: its hook answers "session already ended". This file is the source.

- L6 User request, verbatim (2026-12-15): "Haz pull de este repositorio: https://github.com/CarlosIs2004/SmartPark.git en mi computador en la carpeta github en documentos; además, hay un frontend de referencia implementado; utiliza esta referencia o framework, allí analiza que esta e implementa todo el frontend funcional"
- L7 src/mapa/plano.ts was renamed geometria.ts: next to Plano.tsx it broke imports on Windows, whose file names ignore case.
- L8 State on 2026-12-15. Branch frontend-completo from desarrollo, not pushed. W2 to W7 done. Checked: tsc, oxlint, vitest 7/7, vite build, Playwright 4/4 (Chrome) with Parqueo on PostgreSQL 16 and the Identidad stand-in. Open: RNF-07 on Safari for iOS, CI run of web.yml on GitHub, P-11 and RF-13 still out by S9.

### What exists in web/
- Stack: React 19, React Router 8 (import from `react-router`), Vite 8, TypeScript 6, Vitest 5, Playwright 1.66, oxlint, prettier, qrcode. Scripts in package.json.
- vite.config.ts: proxy /api/identidad -> IDENTIDAD_URL (3000) and /api/parqueo -> PARQUEO_URL (3001), in dev and preview. No CORS change; the gateway will take the same prefixes.
- src/api/: cliente.ts (`pedir`, `ErrorApi` with `estado`, `codigo`, `message`), tipos.ts, identidad.ts, parqueo.ts (`obtenerMapa`, `apiConductor(token)`, `apiEncargado(token)`, `misMensualidades(token)`). Every endpoint W5 and W6 need is already here.
- src/comun/: hooks.ts (`useConsulta` polls, `useAccion` runs one action and shows its error, `useAhora`), Aviso.tsx (`ProveedorAviso`, must wrap the app), Piezas.tsx (Barra, Nota, Etiqueta, Campo, Dato), formato.ts (aHora, aFecha, aDinero, cuentaRegresiva, leerDinero), textos.ts (names of reports and their states), SesionEncargado.tsx (`RequiereEncargado`, `useEncargado`, `useDelEncargado`, `useAccionEncargado`; includes the P-10 login).
- src/mapa/: geometria.ts (routes and distances; 4.4 units = 1 m), Plano.tsx (SVG; `placas` prop is for the panel, `alTocar` to pick a spot).
- src/entrada/: PantallaEntrada.tsx, Qr.tsx (`data-enlace` holds the link, for the tests).
- src/conductor/: AbrirQr, PaginaEstancia, Confirmacion, Estacionado, Novedades, Flechas, Movil, acceso.ts (QR token in localStorage).

### Next steps, in order
1. src/main.tsx: `ProveedorAviso` > router. Routes: / -> /panel (attendant login only), /c AbrirQr, /estancia PaginaEstancia ("Ver mi mensualidad" -> /cuenta; without access: "Escanee el código de la entrada"), /cuenta (W6, back to /estancia), /entrada PantallaEntrada and /panel/* inside `RequiereEncargado`, any other -> /.
2. src/estilos.css for the class names already used. Prototype tokens: navy #0F2A4A, blue #1565C0, green #2E7D32, red #C62828, background #F4F6F9; spots available #C8E6C9, reserved #FFE08A, occupied #F4B4B0; cards radius 16, side menu 236 px, Inter/Segoe UI. The driver screens are phone width.
3. W5 tabs:
   - Panel general (P-09): counters, map with plates, stays, incidents (PENDIENTE -> revisar, then resolver with a solution), register the real spot, last actions.
   - Placas (P-04): requests waiting, correct the plate, provisional id with description, contingency (plate, spot, time), assign a spot to a driver without phone.
   - Estancia y pago (P-05): liquidar stops the time, then pagar the exact `pendiente`; reference is mandatory for TARJETA and TRANSFERENCIA.
   - Salidas (P-06): read the plate, or manual exit with a reason; a vehicle without plate also needs qr_verificado, imagen_verificada and descripcion_verificada.
   - Mensuales: list, register a pass by username of a verified account, resend the code.
   - Simulación (RF-20): entrance reading, failed reading, gate, exit reading.
   - Configuración: six values, minutes and radius are integers.
   - No P-11 tab: out by S9.
4. W6: login with any Identidad account, "Correo no verificado" leads to the six digit code (verificar, reenviar), then own passes. Keep this session apart from the attendant one.
5. Browser check of the complete flow (entrance -> QR -> spot -> gate -> confirm -> payment -> exit) plus lleno, cancelled reservation, unconfirmed spot, reports and another person's access (CP-06).
6. W7. Commit by unit: base (main and styles), panel, account, tests with CI.

### Rules the screens must respect
- Stay states: EN_ESPERA, SOLICITADA, ACTIVA, PAGADA, CERRADA, CANCELADA. Occupation: PENDIENTE, CONFIRMADA, NO_CONFIRMADA. `fecha_limite_confirmacion` is null while the spot is held for review.
- A closed stay answers 401 to the driver with codigo PARQUEADERO_LLENO, RESERVA_CANCELADA or SALIDA_REGISTRADA.
- Exit rejections (409): PLACA_NO_IDENTIFICADA, PAGO_PENDIENTE, GRACIA_VENCIDA, INCIDENCIA_PENDIENTE, COMPROBACIONES_INCOMPLETAS. The manual exit accepts a pending incident.
- Payment rejections (409): SIN_LIQUIDACION, MONTO_NO_COINCIDE, YA_PAGADA, MENSUALIDAD_VIGENTE.
- Endpoints in full: servicios/parqueo/README.md.

### Running it
- Parqueo tests: temporary postgres:17 container on port 5437 with user parqueo, database parqueo_db, password tmp_only and servicios/parqueo/database mounted in /docker-entrypoint-initdb.d; then `DB_PORT=5437 DB_PASSWORD=tmp_only npm run test:e2e`. The old helper script was lost with the temporary folder.
- Identidad still names the attendant role ADMINISTRADOR: Parqueo needs ROL_ENCARGADO=ADMINISTRADOR when both run for real.
- Browser tests can use a stand-in for Identidad like servicios/parqueo/test/app-de-pruebas.ts. Chrome and Firefox are installed (Playwright channel `chrome`); Playwright WebKit for the Safari check is not.
- The .env files belong to the user: the agent does not read or create them. taller_cicd is not edited here.
- Commits: conventional, in English, without AI attribution. Push only when the user asks.
- L6 User (2026-12-14): "Tenía como plan 3 microservicios." then "sí, confirmo Mapas, actualiza el plan". Mapas will be the third microservice, after the web and the Identidad changes (Documents/Plan_Microservicios.md, section 5). Nothing changes here for now: keep the routes in src/mapa/plano.ts behind `rutaHasta` and `largo`, because Mapas will compute them later, and keep using GET /mapa of Parqueo.
