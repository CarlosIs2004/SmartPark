Entrance and exit images in Parqueo and the attendant panel (RF-02, RF-11). Closes T9 of odd/tasks/parqueo.md.
Branch: imagenes-camara, from desarrollo. Delivery: one PR; push and PR only when the user asks.
Tests: servicios/parqueo, `mvn package` and `npm test` in contrato/; web, `npm run lint`, `npm test`, `npm run test:e2e`; whole system, despliegue/prueba-sistema.mjs

## Specs
- S1 RF-01: "Obtener la placa mediante las cámaras de entrada y salida (en el prototipo, mediante lectura simulada: texto o imagen de prueba)." A reading keeps working with text only.
- S2 RF-02: "El encargado ve en su panel la imagen captada por la cámara." "El encargado corrige la placa desde su panel viendo la imagen de la cámara". Also after «Esta no es mi placa» (CP-04).
- S3 RF-02: for a vehicle without a plate, "el sistema guarda la imagen de la cámara de entrada vinculada a la estancia."
- S4 RF-11: the exit of an SP-number needs that "la imagen de la cámara de salida coincide con la imagen guardada al ingresar". The attendant compares both. With an entrance image stored, the exit needs its own.
- S5 Assumption: the images are deleted when the stay ends, like the location of the driver; the document sets no time to keep them.
- S6 Assumption: only the attendant sees them, and only as JPEG of at most 67 KB, so the limit of 100 KB per request stays.

## Tasks
- T1 S1-S6 inline: Parqueo, table imagen_estancia, contract tests. status: done. Risk: item 3 (the manual exit of an SP-number can ask for one more image) and item 2 (who sees the images)
- T2 S1-S4 inline: web, camera images, P-04, P-06, browser flow. status: done
- T3 inline: CI, system test, documents. status: done

## Log
- L1 User (2026-12-27): "si", to "¿Fusiono el PR #15 en desarrollo y sigo con las imágenes de RF-02 y RF-11?"
- L2 RED before the service: 8 of 9 new contract tests failed; the ninth pins the manual exit without images. GREEN 133/133.
- L3 Independent verification (2026-12-27): the service had no regressions, leaks, deadlocks or images left behind. In the web, an image stayed after a rejected reading and went with the next vehicle, and could be sent before its plate was read. Fixed: image and plate arrive together, sending waits for the reading, and each image goes with one reading only. Browser test RED, then GREEN.
- L4 Checks after the fix: camera browser tests 4/4 and detailed flows 6/6 against Parqueo. The whole system in Docker passed before that fix, which only touches the web; the CI repeats it.
- L5 Open: a request waiting for its plate never expires (it was so before), so its image stays until the attendant solves it.
- L6 Next: push and PR to desarrollo, when the user asks.
