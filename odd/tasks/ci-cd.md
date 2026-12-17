# Feature: ci-cd (backend pipeline)

Objective: automate the tests of Identidad and Parqueo and deliver versioned images. Branch: ci-cd, from desarrollo (which contains pruebas). Delivery: ask-on-risk, push only when the user asks.

## Specs
- S1 One pipeline (`.github/workflows/pipeline.yml`) on every push and on pull requests into desarrollo, pruebas and main. `ci.yml` and `parqueo.yml` keep their jobs and become reusable workflows.
- S2 Only the services that changed are tested; tags, main and new branches test everything.
- S3 System test: both services and their databases with docker compose, checked over HTTP by `despliegue/prueba-sistema.mjs` with the real Identidad.
- S4 CD: images to ghcr.io on main (`latest`, `sha-…`) and on tags `v*` (version), plus a GitHub release with the deployment package.
- S5 One required check, «Resultado del CI», for the branch rules.
- S6 Frontend out of this branch: its tests go in a separate branch on top of this one.

## Tasks
- C1 S3 Dockerfiles of Identidad and Parqueo, docker-compose.yml, demo accounts SQL, .env.example. status: done; compose validated, images not built locally (Docker Hub blocked in the agent sandbox), built by the first pipeline run.
- C2 S3 despliegue/prueba-sistema.mjs. status: done, 24/24 checks against real Identidad + Parqueo (PostgreSQL 16, native).
- C3 S1,S2,S4,S5 pipeline.yml and reusable ci.yml, parqueo.yml. status: done, actionlint clean, change detection tested with simulated events.
- C4 S5 branch rules in GitHub. status: pending, owner of the repository (Documents/CI_CD_SmartPark.md §3).

## Log
- L1 User request, verbatim (2026-12-15): "en una nueva rama implementa el flujo ci-cd para automatizar pruebas explicame como lo harias"
- L2 User correction, verbatim: "no es apartir de la rama del back y pruebas"; then: "de la rama de desarrollo y pruebas y crea otra rama para pruebas del frontend".
- L3 Identidad still names the attendant ADMINISTRADOR: compose sets ROL_ENCARGADO=ADMINISTRADOR.
- L4 Demo passwords are hashed in SQL with pgcrypto (bcrypt $2a$), accepted by bcryptjs.
- L5 Running the whole stack in Docker on the user's computer (2026-12-16): the panel got HTTP 503 after 60 requests. Parqueo asks Identidad /auth/perfil on every attendant request from one address, and Identidad limited each address to 60 a minute; the panel makes about 100. A native run had not shown it. Fix: @SkipThrottle on /auth/perfil (JWT still required; login, registro and codes keep their limits). Regression: Lab04 test I14 (fails without the fix, passes with it) and a 90-request check in despliegue/prueba-sistema.mjs.
