# Parqueo

Microservicio de SmartPark para el parqueadero, en Java con Spring Boot. Tiene su propia base, `parqueo_db`, y no depende de `taller_cicd`.

## Ejecutar

```bash
cp .env.example .env      # cambiar DB_PASSWORD
docker compose up -d      # PostgreSQL en el puerto 5436
set -a; . ./.env; set +a  # pasa la configuración a las variables de entorno
mvn spring-boot:run       # http://localhost:3001
```

Requiere Java 25 y Maven 3.9.

La primera vez, Docker crea `parqueo_db` con el plano (4 zonas y 18 puestos) y la base vacía `parqueo_test`.

## Endpoints

| Método | Ruta | Descripción |
| :-- | :-- | :-- |
| GET | `/mapa` | Zonas, puestos con su estado y totales por estado. Público, sin datos de conductores |
| POST | `/simulacion/lectura-entrada` | Encargado. Simula la lectura de la cámara: `{ "placa": "DEM-1234" }` |
| POST | `/simulacion/talanquera-entrada` | Encargado. Registra el ingreso: `{ "id_estancia": "…" }` |
| GET | `/entrada/actual` | Encargado. Vehículo en la entrada y estado de su QR, para la pantalla |
| GET | `/entrada/en-espera` | Encargado. Solicitudes con la placa por corregir |
| PATCH | `/entrada/:id/placa` | Encargado. Corrige la placa: `{ "placa": "DEM-1234" }` |
| PATCH | `/entrada/:id/provisional` | Encargado. Vehículo sin placa: `{ "descripcion": "Kia Rio rojo" }` |
| POST | `/entrada/:id/placa-incorrecta` | Encargado. «Esta no es mi placa» desde la pantalla de la entrada |
| POST | `/entrada/:id/destino` | Encargado. Asigna el puesto a un conductor sin celular: `{ "id_zona": "…" }` |
| POST | `/entrada/:id/qr` | Encargado. Emite el token que se muestra como QR |
| POST | `/conductor/sesion` | Conductor. Abre la sesión al escanear el QR |
| POST | `/conductor/destino` | Conductor. Elige el bloque y recibe el puesto más cercano: `{ "id_zona": "…" }` |
| POST | `/conductor/ubicacion` | Conductor. Envía su posición y responde si puede confirmar: `{ "x": 33.75, "y": 48.86, "precision_m": 5 }` |
| POST | `/conductor/ocupacion` | Conductor. «Estacioné aquí». Con `{ "codigo_puesto": "B-13" }` confirma en otro puesto |
| GET | `/encargado/incidencias` | Encargado. Alertas y novedades abiertas con placa y puesto |
| POST | `/encargado/incidencias/:id/revision` | Encargado. La marca «en revisión» |
| POST | `/encargado/incidencias/:id/resolucion` | Encargado. La cierra: `{ "solucion": "…" }` |
| POST | `/encargado/estancias/:id/ocupacion` | Encargado. Registra el puesto real: `{ "codigo_puesto": "B-13" }` |
| GET | `/encargado/estancias` | Encargado. Vehículos dentro, con lo pagado y la hora límite de salida |
| POST | `/encargado/estancias/:id/liquidacion` | Encargado. Calcula el cobro y detiene el tiempo en ese momento |
| POST | `/encargado/estancias/:id/pagos` | Encargado. Confirma el pago: `{ "monto": 2, "metodo": "EFECTIVO", "referencia": "…" }` (`EFECTIVO`, `TARJETA` o `TRANSFERENCIA`) |
| POST | `/simulacion/lectura-salida` | Encargado. Simula la cámara de salida: `{ "placa": "DEM-1234" }`. Si todo está en orden, cierra la estancia |
| POST | `/simulacion/imagen-salida` | Encargado. Imagen de salida de un vehículo sin placa: `{ "id_estancia": "…", "imagen": "…" }` |
| GET | `/encargado/estancias/:id/imagenes` | Encargado. Imágenes de la estancia: `{ "entrada": "…", "salida": null }` |
| POST | `/encargado/estancias/:id/salida` | Encargado. Salida manual: `{ "motivo": "…", "qr_verificado": true, "imagen_verificada": true, "descripcion_verificada": true }` |
| POST | `/encargado/contingencia` | Encargado. Carga un registro de la planilla: `{ "placa": "DEM-1234", "codigo_puesto": "C-03", "fecha_hora_ingreso": "2026-12-14T08:30:00-05:00" }` |
| GET | `/configuracion` | Encargado. Tarifa, tiempos y radio de ubicación |
| PATCH | `/configuracion` | Encargado. Cambia solo los valores enviados: `{ "valor_fraccion": 1.5 }` |
| GET | `/encargado/auditoria` | Encargado. Últimas 50 acciones registradas |
| GET | `/cuenta/mensualidades` | Cualquier cuenta de Identidad. Sus propias mensualidades |
| GET | `/mensualidades` | Encargado. Mensualidades con su vigencia |
| POST | `/mensualidades` | Encargado. Registra una para una cuenta verificada: `{ "username": "…", "placa": "DEM-1234", "metodo": "EFECTIVO" }` |
| GET | `/conductor/novedades` | Conductor. Sus novedades con estado y solución |
| POST | `/conductor/novedades` | Conductor. Reporta una: `{ "tipo": "PUESTO_OCUPADO", "observacion": "…", "codigo_puesto": "B-12" }` |
| GET | `/conductor/estancia` | Conductor. Su estancia |
| POST | `/conductor/placa-incorrecta` | Conductor. «Esta no es mi placa» desde el celular |

## Plano de Mapas

Con `MAPAS_URL`, Parqueo toma de Mapas el plano y el orden de cercanía. Lo carga al arrancar, guarda la última copia en memoria y la renueva como máximo cada 30 segundos, al recibir pedidos. Si Mapas deja de responder, sigue asignando puestos con esa copia. Solo responde 503 si nunca pudo cargarla. La copia se pierde al reiniciar Parqueo.

Sin `MAPAS_URL` usa el plano de su propia base.

## Acceso

Todas las rutas protegidas usan `Authorization: Bearer <token>`.

- **Encargado:** el token es el JWT de Identidad. Parqueo lo valida con `GET /auth/perfil` (`IDENTIDAD_URL`) y exige el rol `ROL_ENCARGADO`.
- **Conductor:** el token es el del QR. Da acceso solo a su estancia.

Las coordenadas están en metros desde la esquina superior izquierda del plano.

## Reglas de la reserva

- El orden de cercanía de cada bloque está en la tabla `cercania`, tomado del prototipo.
- La reserva dura `minutos_reserva` de la tarifa vigente (5 por defecto). Si el vehículo no ingresa, se cancela y el puesto vuelve a «Disponible».
- Si el acceso del conductor terminó, la respuesta 401 trae `codigo`: `PARQUEADERO_LLENO`, `RESERVA_CANCELADA` o `SALIDA_REGISTRADA`.

## Confirmación de ocupación

- La app envía la ubicación cada pocos segundos a `/conductor/ubicacion`. El botón se activa cuando `puede_confirmar` es `true`; si no, `motivo` dice qué falta.
- Condiciones: ubicación y precisión dentro del radio del puesto (10 m por defecto) y 60 segundos sin desplazarse más de 5 m.
- Un corte de señal de hasta 20 segundos no reinicia el minuto.
- Para confirmar en otro puesto, la app envía su `codigo_puesto` en ambas rutas.
- No se guarda el recorrido: solo la última posición y un punto de referencia, que se borran al confirmar o al vencer el tiempo.
- Si el tiempo de reserva vence sin confirmación, el puesto se libera, `ocupacion` queda en `NO_CONFIRMADA` y se crea una incidencia para el encargado.

## Cobro y salida

- Total = ⌈(hora de cobro − hora de ingreso) / `minutos_fraccion`⌉ × `valor_fraccion`, con mínimo de una fracción.
- La liquidación fija la hora de cobro, para que el valor no cambie mientras se cobra. Vale durante `minutos_gracia` (15 por defecto); después hay que liquidar de nuevo.
- El monto debe coincidir con `pendiente`. Si no, el pago no se registra.
- La gracia para salir se cuenta desde la hora de cobro. Si vence, se liquida otra vez desde el ingreso y se cobra la diferencia; aunque sea cero, hay que confirmarla con `monto: 0`.
- La lectura de salida responde 409 con `codigo`: `PLACA_NO_IDENTIFICADA`, `PAGO_PENDIENTE`, `GRACIA_VENCIDA` o `INCIDENCIA_PENDIENTE`.
- La salida manual exige motivo y pago vigente. Un vehículo con identificador SP exige además las tres comprobaciones.

## Mensualidades

- Solo para cuentas verificadas: Parqueo lo consulta en `GET /auth/admin/usuarios` de Identidad con el token del encargado.
- Dura desde el pago hasta el mismo día del mes siguiente. El valor es `valor_mensualidad` de la tarifa vigente. Se puede renovar cuando vence.
- Si está vigente al ingresar, la estancia queda como `es_mensual` y sale sin cobro. Si vence durante la estancia, se cobra solo el tiempo posterior.
- Los pagos con `TARJETA` o `TRANSFERENCIA` exigen `referencia`, aquí y en el cobro por estancia.

## Imágenes de las cámaras

- `lectura-entrada` y `lectura-salida` aceptan un campo opcional `imagen`: un JPEG en base64 de hasta 67 KB. Sin él, la lectura es solo texto.
- La imagen de entrada sirve para corregir la placa (RF-02). La de una salida rechazada queda para que el encargado la revise.
- Si un vehículo con identificador provisional tiene imagen de ingreso, su salida manual exige también la de salida (RF-11). Quien compara las dos es el encargado.
- Solo el encargado las ve. Se borran cuando la estancia se cierra o se cancela.

## Novedades

- Tipos: `PUESTO_OCUPADO`, `PUESTO_DANADO`, `PUESTO_MAL_ASIGNADO`, `UBICACION_NO_VALIDADA` y `OTRO`. La observación es obligatoria (máximo 300 caracteres).
- `PUESTO_OCUPADO` antes de confirmar: el conductor recibe el siguiente puesto más cercano y tiempo nuevo. El anterior queda «Ocupado» hasta que el encargado resuelva la novedad o registre ahí al otro vehículo.
- `UBICACION_NO_VALIDADA` antes de confirmar: el puesto no se libera por tiempo. Se cierra sola si el encargado confirma el puesto; si la resuelve sin confirmarlo, el tiempo de reserva empieza de nuevo.
- Conviene enviar `codigo_puesto`: evita que un doble toque se aplique al puesto nuevo.
- Con una novedad o alerta abierta, la salida requiere autorización manual (RF-11).
- `PLACA_YA_DENTRO` la crea el sistema cuando la cámara de entrada lee una placa que ya está dentro. El ingreso se rechaza. No se repite mientras esté abierta y muestra el puesto actual del vehículo. La cierran el encargado o la salida.

## Configuración y casos sin sistema

- Cada cambio de configuración cierra la tarifa vigente y abre otra; los pagos conservan la suya. Un cobro ya calculado mantiene su valor. El radio se aplica a todos los puestos.
- **Conductor sin celular (RN-09):** asignar el puesto con `/entrada/:id/destino`, registrar el ingreso y confirmar la ocupación desde el panel. No hace falta el QR.
- **Contingencia (RN-10):** cada registro crea una estancia con `es_contingencia`, con el puesto ya ocupado, que cobra desde la hora anotada. Enviar la hora con su zona (`-05:00`).

## Datos de prueba

`semilla/semilla.sql` tiene datos de demostración enlazados a las cuentas demo (`despliegue/identidad/90_cuentas_demo.sql`): `mensual01` con la mensualidad vigente de `PBA-1234`, dos vehículos dentro (`PBA-1234` en A-02 y `PCC-7788` en B-12) y tres estancias cerradas y pagadas. Solo la carga el stack completo con `SEMILLA=1` (ver `Documents/CI_CD_SmartPark.md`), mediante `database/99_semilla.sh`. Está fuera de `database/*.sql` para que las pruebas y el CI no la carguen.

## Cambios en la base

Los archivos de `database/` se aplican solo al crear el volumen. Una base existente que se quiera conservar necesita los archivos nuevos a mano: ver `Documents/CI_CD_SmartPark.md`. En desarrollo también se puede recrear (se pierden sus datos):

```bash
docker compose down -v && docker compose up -d
```

## Pruebas

```bash
mvn package                      # compila y corre las unitarias
cd contrato && npm ci && npm test   # Node 24
```

Las pruebas de `contrato/` levantan el servicio compilado (`target/parqueo.jar`) como un proceso aparte y lo comprueban solo por HTTP y por su base. No dependen del lenguaje: son las mismas que pasaba la versión en NestJS. Usan PostgreSQL real y en cada ejecución borran y vuelven a crear solo `parqueo_test`.

Para no esperar los tiempos reales, acortan con `TEMPORIZADOR_MS` la revisión de vencimientos (5 segundos) y con `MAPAS_RENOVAR_MS` la renovación del plano (30 segundos). `VER_REGISTROS=1` muestra los registros del servicio.
