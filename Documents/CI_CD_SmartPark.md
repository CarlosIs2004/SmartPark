# SmartPark: integración y entrega continuas (CI/CD)

Grupo 4 · diciembre de 2026 · Archivo principal: `.github/workflows/pipeline.yml`

## 1. Qué automatiza

| Etapa | Cuándo corre | Qué hace | Si falla |
| :-- | :-- | :-- | :-- |
| Detectar cambios | Siempre | Compara con la rama base y decide qué servicios probar | — |
| Identidad (`ci.yml`) | Cambió `taller_cicd/` | Unitarias con cobertura de Persona y Rol, integración con PostgreSQL, autenticación por HTTP (Lab 04) | El pull request no se puede fusionar |
| Parqueo (`parqueo.yml`) | Cambió `servicios/parqueo/` | Compilación en Java sin advertencias, pruebas unitarias (JUnit) y 124 pruebas de contrato por HTTP con PostgreSQL (CP-01 a CP-15 y el contrato con Mapas) | El pull request no se puede fusionar |
| Mapas (`mapas.yml`) | Cambió `servicios/mapas/` | Lint y formato con Ruff, y 9 pruebas HTTP con PostgreSQL en pytest (plano y rutas) | El pull request no se puede fusionar |
| Web (`web.yml`) | Cambió `web/` o Parqueo | Lint, compilación, unitarias (Vitest) y 4 flujos en Chrome contra el Parqueo real (Playwright) | El pull request no se puede fusionar |
| Sistema completo | Cambió algún servicio, la web, `despliegue/` o `docker-compose.yml` | Construye las imágenes, levanta todo con `docker compose` y ejecuta `despliegue/prueba-sistema.mjs` (HTTP) y `web/e2e/sistema.spec.ts` (navegador, a través de nginx) | Sube los registros y el reporte de Playwright como artefactos |
| Publicar (CD) | Push a `main` o etiqueta `v*` | Publica las imágenes en GitHub Packages (`ghcr.io`) | No se publica nada |
| Versión (CD) | Etiqueta `v*` | Crea la versión en GitHub con el paquete de despliegue | — |
| Resultado del CI | Siempre | Un solo check que resume todos los anteriores | Bloquea la fusión |

La prueba de sistema no repite las pruebas de cada servicio: comprueba el contrato entre ellos con los servicios reales. La versión de navegador usa la imagen de la web (nginx), que enruta `/api/identidad`, `/api/parqueo` y `/api/mapas`, y las cuentas reales de Identidad. Parqueo acepta los tokens de Identidad (RNF-03), el puesto asignado es el primero libre en el orden de cercanía que da Mapas (RF-05), una estancia completa llega de la placa a la salida (RF-01 a RF-12, CP-03, CP-05, CP-06) y una mensualidad se registra para una cuenta verificada en Identidad (RF-21).

## 2. Flujo de ramas

```text
rama de tarea ──PR──▶ desarrollo ──PR──▶ pruebas ──PR──▶ main ──tag v1.0.0──▶ versión
     CI                  CI               CI           CI + imágenes      imágenes 1.0.0 + release
```

Cada push a cualquier rama corre el CI. Así, una tarjeta del Kanban pasa a «En revisión» con su evidencia ya verificada.

## 3. Configuración que debe hacer el dueño del repositorio

En GitHub, *Settings → Branches → Add branch ruleset*, para `desarrollo`, `pruebas` y `main`:

1. Exigir pull request antes de fusionar, con 1 aprobación. Así se cumple la regla de que quien programa un módulo no lo prueba (sección 7.1).
2. Exigir el check **«Resultado del CI»** y que la rama esté al día.
3. Bloquear los push forzados.

No hacen falta secretos nuevos. `DB_TEST_PASSWORD` ya existe para `ci.yml`, y la publicación usa el `GITHUB_TOKEN` de cada ejecución. Las imágenes quedan privadas al publicarse. Para que el docente las descargue, hay que marcarlas como públicas en *Packages*.

## 4. Ejecutar el sistema

```bash
cp .env.example .env          # complete las claves
docker compose up -d --build  # o, con imágenes publicadas: docker compose pull && docker compose up -d
node despliegue/prueba-sistema.mjs
```

| Servicio | Dirección |
| :-- | :-- |
| Web | http://localhost:8080 |
| Identidad | http://localhost:3000 |
| Parqueo | http://localhost:3001 |
| Mapas | http://localhost:3002 |
| Bandeja de correo simulada (códigos de verificación) | http://localhost:8025 |

Cuentas de demostración, ficticias (RE-07): `encargado01` y `mensual01`, con la clave `smartpark1`. `encargado01` es la primera cuenta de la instalación (RF-24); las demás se crean en «Cuentas de encargado» y se activan con el código que llega a la bandeja simulada.

Una instalación sin las cuentas de demostración necesita que se cargue su primer encargado con SQL, como lo hace `despliegue/identidad/90_cuentas_demo.sql`.

Una base de Identidad creada antes de esta versión necesita la tabla del registro de cuentas:

```bash
docker compose exec -T db-identidad psql -U identidad -d identidad_db -v ON_ERROR_STOP=1 < taller_cicd/database/04_cuentas.sql
```

Y una base de Parqueo creada antes necesita la tabla de las imágenes. Sin ella, no se pueden cerrar ni cancelar estancias:

```bash
docker compose exec -T db-parqueo psql -U parqueo -d parqueo_db -v ON_ERROR_STOP=1 < servicios/parqueo/database/10_imagenes.sql
```

### Datos de prueba (opcional)

Con `SEMILLA=1` en `.env`, la base de Parqueo se crea con datos de demostración (`servicios/parqueo/semilla/semilla.sql`): `mensual01` con la mensualidad vigente de `PBA-1234`, dos vehículos dentro (`PBA-1234` en A-02 y `PCC-7788` en B-12) y tres estancias cerradas y pagadas. Se carga solo al crear el volumen; para aplicarla a una base existente: `docker compose down -v && docker compose up -d` (se pierden los datos). Sin la variable, la base empieza vacía, como en el CI. `despliegue/prueba-sistema.mjs` espera la base vacía: no ejecutarla con la semilla.

### Límite de inicios de sesión

Identidad acepta 10 inicios de sesión por minuto por dirección (`auth.controller.ts`). Detrás de nginx todos los navegadores llegan con la dirección del contenedor de la web, así que ese límite es para todo el sistema. Para la demostración basta. Para uso real, Identidad debe tomar la dirección de `X-Forwarded-For` (`trust proxy`). Las ejecuciones del CI hacen 8 inicios de sesión.

## 5. Publicar una versión

```bash
git checkout main && git pull
git tag v1.0.0 && git push origin v1.0.0
```

El pipeline prueba todo, publica `smartpark-identidad:1.0.0`, `smartpark-parqueo:1.0.0` y `smartpark-web:1.0.0` y crea la versión con `smartpark-v1.0.0.tar.gz`. Ese paquete trae el compose, las bases y las cuentas de demostración. Para volver a una versión anterior, basta con `SMARTPARK_VERSION=<versión> docker compose up -d`.

## 6. Relación con el documento del proyecto

| Documento (Grupo4_Taller2.1) | Cómo lo cubre el pipeline |
| :-- | :-- |
| I-03: ≥ 95 % de pruebas pasadas, 100 % en módulos críticos | Ninguna fusión con pruebas fallidas |
| I-04: 0 bugs graves al cerrar un incremento | El incremento se cierra con el check en verde |
| Criterio global: versión estable que se pueda demostrar | Cada versión `v*` queda en ghcr.io y en Releases |
| Mantenimiento: regresión antes de publicar | Toda versión pasa por el CI completo |
| RE-03 / RF-20: sin hardware real | La prueba de sistema usa los eventos simulados |
