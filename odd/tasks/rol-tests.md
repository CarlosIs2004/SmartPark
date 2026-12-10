# Feature: rol-tests

Finish the test suite for the roles module (taller_cicd/backend/src/rol) following the Persona test structure, and wire it into CI.
Branch: desarrollo. Commits per task, no push.

## Specs

- S1: "aplica las pruebas unitarias para el CRUD de roles, sigue la misma esctrutura que las pruebas unitarias de personas." Unit tests for RolService and RolController (typed mocks, ARRANGE/ACT/ASSERT, success and failure per operation).
- S2: "Aplica los test con el codigo necesario" — tests for the validation decorators of CreateRolDto, UpdateRolDto (PartialType inheritance) and AsignarRolDto.
- S3: "acabar los test" — integration tests for RolService against PostgreSQL, same structure as persona.integration.spec.ts (port 5435, DB_TEST_PASSWORD, synchronize). `test:unit` must not run any `*.integration.spec.ts`; `test:integration` must run Persona and Rol integration specs.
- S4: "Sí, incluir CI" — ci.yml measures coverage of the roles service/controller and runs the roles integration tests.
- S5: "Hacelos vos" — one commit per task on desarrollo, Spanish Conventional Commit message, no push.

## Tasks

- T1 [S1] inline — commit existing RolService/RolController unit tests (R01-R20, RC01-RC07). Commit: 41d73f9
- T2 [S2] inline — DTO validation unit tests (rol.dto.spec.ts). Commit: a028ebc
- T3 [S3] inline — rol.integration.spec.ts + package.json test:unit/test:integration patterns. Commit: 7017bef
- T4 [S4] inline + verify (Risk: item 5, CI) — ci.yml coverage for src/rol. Commit: de6ca09

## Log

- L1: "APLici ODD para hacer el plan y acabar los test"
- L2: Context: previous requests in session — "aplica las pruebas unitarias para el CRUD de roles, sigue la misma esctrutura que las pruebas unitarias de personas." and "Aplica los test con el codigo necesario".
- L3: Decisions (ask_user_question): CI → "Sí, incluir CI"; Commits → "Hacelos vos".
- L4: Evidence before start: 44 unit tests passing; rol.service.ts 100% lines, rol.controller.ts 100% lines; no rol integration spec; test:unit only ignores persona.integration.spec.ts.
- L5: Results: test:unit 7 suites / 54 tests; test:integration 2 suites / 8 tests (throwaway postgres:17 on 5435); mutation checks failed the expected tests (R12, RC06, D04/D08, I04). CI coverage step: rol.service/controller/dto 100% lines.
- L6: gentle-ai-verify on T4 (Risk item 5): S3 PASS, S4 PASS. Advisories: artifact name `cobertura-persona` and workflow name still say Persona; first CI run on a fresh DB not observed locally.
- L7: Slice boundary: desarrollo is ~2176 authored lines ahead of origin/main across 24 commits; choose the delivery shape (PR split) when publishing.
