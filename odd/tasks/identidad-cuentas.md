Accounts in Identidad: the attendant manages attendant accounts (RF-24) and registers monthly drivers (RF-13).
Branch: identidad-cuentas, from desarrollo. Delivery: one PR; push and PR only when the user asks.
Tests: in taller_cicd/backend, `npm run test:unit` and `npm run test:e2e:lab04` (PostgreSQL biblioteca_test, port 5434); in web, `npm run lint`, `npm test`, `npm run test:e2e`; whole system, despliegue/prueba-sistema.mjs.

## Specs
- S1 RF-24: "Permitir a un encargado autenticado crear, habilitar y deshabilitar cuentas de encargado." Inputs: "nombre, usuario y correo del nuevo encargado".
- S2 RF-24: "La cuenta nueva queda «pendiente de activación» y solo pasa a «habilitada» cuando su titular define la contraseña en su primer inicio de sesión (P-10). Una cuenta «deshabilitada» no puede iniciar sesión."
- S3 RF-24: "Cada creación, habilitación o deshabilitación queda registrada con usuario, fecha y hora (RNF-09)."
- S4 RF-24: "un encargado no puede deshabilitar su propia cuenta, para que siempre quede al menos una cuenta habilitada."
- S5 RF-13: "Permitir que el encargado registre a los conductores mensuales"; "El sistema guarda los datos definidos para el conductor y permite consultarlos posteriormente." Public registration ends.
- S6 CP-16: "Crear una cuenta de encargado, verificar que no pueda operar hasta definir su contraseña, iniciar sesión con ella, deshabilitarla y comprobar que se rechace el inicio de sesión; intentar crear una cuenta sin autenticación y verificar el rechazo."
- S7 CP-12: "Registrar un conductor e ingresar un código correcto, uno incorrecto y uno vencido; solo el correcto y vigente verifica la cuenta."
- S8 Assumption: the holder proves who they are with the one-time code sent to their e-mail and defines the password with it. Same for attendants and drivers, as Plan_Microservicios §8 proposed.
- S9 Assumption: the roles keep their names (ADMINISTRADOR, LECTOR); renaming them stays in Plan_Microservicios §4.

## Tasks
- T1 S1-S5,S7-S9 inline: Identidad service, migration 04_cuentas.sql, HTTP tests. status: done. Risk: item 2 (accounts and access) and item 3 (POST /auth/registro ends, POST /auth/verificar asks for a password)
- T2 S1-S8 inline: web, P-10 first login, P-11 accounts, driver registration, stand-in. status: done
- T3 S6 inline: system test, compose, CI, documents. status: done

## Log
- L1 User (2026-12-27): "Voy a comparar con el documento y mira que no más falta." Then, asked whether Identidad in taller_cicd could be changed for RF-24 and RF-13: "si modificalo nomas"
- L2 RED before the service: 21 of 24 HTTP tests failed. Screenshots at 1280 px showed the action buttons cut off by the tables; the contact data moved under the name.
- L3 Independent verification (2026-12-27): no takeover, escalation, race or deadlock in the new routes. Fixed with tests: codes per account limited to 5 an hour (each one allows 5 attempts), identification required for drivers, same lock order in reenviar and verificar. The release notes now mention 04_cuentas.sql.
- L4 Open, existed before: POST /rol/asignar gives the attendant role and PATCH /persona/:id changes the e-mail without a record, DELETE /rol/:id can disable the attendant role for everyone, reenviar takes longer for a pending account, the limits per address are shared behind nginx.
- L5 Next: push and PR to desarrollo, when the user asks.
