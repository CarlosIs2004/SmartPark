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
- W2 S1,S2 inline: project, API client, sessions, plan and routes, styles. status: pending
- W3 S3 inline: entrance screen. status: pending
- W4 S4,S5 inline: driver app. status: pending
- W5 S6 inline: attendant panel. status: pending
- W6 S7 inline: monthly driver account. status: pending
- W7 S8 inline: end-to-end tests in the browser and CI. status: pending

## Log
- L1 User request, verbatim (2026-12-14): "Crea el plan ODD para hacer en front  completo y crea"
- L2 Nobody else has pushed a frontend: only the user's commits exist in the remote branches, so it is built here.
- L3 Route: inline. The user has not asked for subagents.
