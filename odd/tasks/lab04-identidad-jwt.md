Lab 04 (Identidad, JWT e integración) applied to taller_cicd/backend from lab04-kit, adapted to Linux and to this repo.
Guide: Documents/Laboratorio04_Guia_Identidad_JWT.md (page 1 only; tests/CI come from the kit).
Branch: desarrollo.

## Specs
- S1 Kit install: "Copia entidades/DTO/controlador/servicio base, SQL incremental y pruebas; instala npm y secretos locales." Adapted: no PowerShell; reuse existing src/auth/roles.* and src/rol/entities/usuario-rol.entity.ts; SQL as database/03_auth.sql; register AuthModule; "configura DB_* para la base de pruebas".
- S2 DB prep: "Inicia PostgreSQL y Mailpit definidos en YAML manual; aplica el SQL nuevo y crea biblioteca_test." Verify "el nuevo campo correo_verificado, la tabla verificacion_usuario y los roles iniciales".
- S3 OTP: "genere un código aleatorio de seis dígitos, lo proteja mediante HMAC-SHA-256 y utilice una comparación de tiempo constante". "Genero randomInt(0, 1_000_000)". "if (!/^\d{6}$/.test(codigo) || !/^[a-f0-9]{64}$/.test(resumen)) return false;"
- S4 JWT module: "Añadir: PassportModule y JwtModule.registerAsync".
- S5 Login: "comparar contraseña con bcrypt, rechazar cuentas no verificadas y firmar el token si las credenciales son correctas."
- S6 Strategy: "verifica firma y vencimiento del token, comprueba que la cuenta siga activa y obtiene roles actuales de PostgreSQL."
- S7 Roles: "sin token - 401; con token de LECTOR - 403; con ADMINISTRADOR - 200."
- S8 Protect CRUD: "actualmente las rutas son públicas, una vez introducido JWT deben quedar restringidas al Administrador" in persona.controller.ts; "Repetir en rol.controller.ts".
- S9 Tests: "Unitarias del código, pruebas HTTP con PostgreSQL de pruebas y build." (kit U01-U03, I01-I08, only against biblioteca_test).
- S10 CI: "Workflow job para integrar-auth."

## Tasks
- T1 S1,S2 inline: install kit, SQL 03, mailpit, AuthModule, DB_* env, Linux scripts. commit: 6a31fb3
- T2 S3 inline: codigo.service.ts + U01-U03. commit: 46a90b5
- T3 S4-S7 inline: JwtModule/Passport, login, jwt.strategy. commit: 46a90b5
- T4 S8 inline: guard persona and rol controllers. commit: 46a90b5
- T5 S9 inline: run unit, e2e (biblioteca_test), build. commit: 46a90b5 (unit 59/59, e2e 11/11, build ok)
- T6 S10 inline: integrar-auth job in .github/workflows/ci.yml. commit: f361734 (not run on GitHub)
- T7 verify (Risk item 2 auth/guards) + native assess. verify: no blockers, 3 minor fixed; native review blocked: no model for review-risk (lineage review-c2b0ee2d5c2a1f4c); re-verify mxht2pf5: pass S1-S9, S10 not runnable locally; I12-I13 added in 14fc85b (e2e 13/13); I12 hardened in 0a0e00a (control run with JWT_SECRET=foreign key fails I12 as expected); independent verify mxht6x73 on 0a0e00a: pass (13/13, control fails I12 only)

## Log
- L1 User: "Vamos con el taller /home/carlosdev/Descargas/lab04-kit aqui esta los complementos"
- L2 User: "esta en documentos se LLama laboratorio04." -> Documents/Laboratorio04_Guia_Identidad_JWT.md
- L3 User chose: "Lo implementás vos completo" (6 steps, commits per stage on desarrollo).
- L4 Constraint: taller_cicd/.env is blocked for the agent; secrets are passed via process env for local runs and the user appends them to .env.
