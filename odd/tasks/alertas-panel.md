Alert for a plate that is already inside, and «Parqueadero lleno» in the attendant panel (P-09).
Branch: alertas-panel, from desarrollo. Delivery: one PR; push and PR only when the user asks.
Tests: servicios/parqueo, `mvn package` and `npm test` in contrato/; web, `npm run lint`, `npm test`, `npm run test:e2e`

## Specs
- S1 Section 10.1: "El sistema rechaza el ingreso si la placa leída ya tiene una estancia activa, porque una misma placa no puede estar dos veces dentro del parqueadero, y alerta al encargado para que revise el vehículo."
- S2 RF-11: "una incidencia impide la autorización automática y permite intervención del encargado." The open alert does the same.
- S3 RF-06, agreement: "el aviso de «Parqueadero lleno» aparezca también en el panel del encargado (P-09)".
- S4 Assumption: only a reading at the entrance creates the alert. In a correction or a contingency record the attendant types the plate and sees the rejection at once.
- S5 Assumption: repeated readings do not repeat an open alert, and confirming the spot does not close it: only the attendant or the exit do.

## Tasks
- T1 S1,S2,S4,S5 inline: Parqueo and contract tests. status: done. Risk: item 3 (closing alerts is shared by the confirmation of the spot and the exit)
- T2 S1,S3 inline: web and browser flows. status: done

## Log
- L1 User (2026-12-28): "sí, sigue con la alerta y el parqueadero lleno"
- L2 RED before the service: 3 of 5 new contract tests failed; the other two pin what must not raise the alert. The confirmation of the spot closed every system alert, so this type is excluded there.
- L3 Independent verification (2026-12-28): the alert was lost when the spot changed during the reading, and after a change it named the old spot and was repeated. Fixed with tests N16 to N18, which fail on the version before the fix: the stay is locked before the alert is added, there is one open alert per stay, and its spot is the one the stay holds now. A vehicle that came in after the reading started does not raise it (the race of the gate, seen in 2 of 80 tries; no test of its own).
- L4 Checks after the fix: contract 141/141, web flows 8/8, camera tests 4/4. The whole system in Docker is left to the CI.
- L5 Open: the image of the rejected vehicle is not kept; no requirement asks for it.
- L6 Next: push and PR to desarrollo, when the user asks.
