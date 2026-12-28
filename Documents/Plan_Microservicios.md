# SmartPark: plan de microservicios

Grupo 4 · Actualizado el 27 de diciembre de 2026 · Complementa a `Grupo4_Taller2.1.md`

## 1. Decisión

El sistema final tendrá **tres microservicios** (Identidad, Parqueo y Mapas), un API Gateway y una aplicación web. El backend de `taller_cicd` es el primero de ellos.

| Pieza | Responsabilidad | Base de datos | Estado |
| :-- | :-- | :-- | :-- |
| **API Gateway** | Entrada única; solo enruta | No tiene | Por hacer |
| **Identidad** | Personas, cuentas, roles, login y código por correo: RF-13, RF-19, RF-24, RNF-03 | `identidad_db` | Hecho en `taller_cicd`; falta renombrar los roles (sección 4) |
| **Parqueo** | Ingreso, QR, estado y reserva de los puestos, ocupación, cobro, salida, mensualidades, novedades y simulación | `parqueo_db` | Servidor hecho en `servicios/parqueo`; faltan las imágenes de entrada y salida y la verificación final |
| **Mapas** | Plano con zonas y coordenadas, orden de cercanía (RF-05) y rutas (RF-07, RF-14) | `mapas_db` | Hecho en `servicios/mapas`: entrega el plano (`GET /plano`) y las rutas (`GET /rutas/{codigo}`), con su CI. Parqueo ya lo consume; la web todavía calcula las rutas por su cuenta |
| **Web** | Pantalla de la entrada, aplicación del conductor y panel del encargado | No tiene | En construcción en `web/` |

**Tecnologías** (decisión del 27 de diciembre): cada microservicio usa una distinta.

| Servicio | Tecnología | Estado |
| :-- | :-- | :-- |
| Identidad | TypeScript con NestJS | Hecho |
| Mapas | Python con FastAPI | Hecho |
| Parqueo | Java con Spring Boot | Hecho |

Los tres usan PostgreSQL, cada uno con su base. Se comunican por HTTP y JSON, así que cambiar la tecnología de uno no obliga a cambiar los demás.

**Por qué este corte:** estancias, estado de los puestos y cobro cambian juntos y necesitan una misma transacción, así que permanecen en Parqueo. El plano no cambia durante una estancia y puede vivir en otro servicio sin coordinar transacciones.

**Costo aceptado:** Mapas agrega una base, un CI y una dependencia de red para asignar puestos. La regla 7 de la sección 2 limita su efecto.

**Orden de trabajo:** Mapas → imágenes de Parqueo (T9) → web → API Gateway → pruebas de todo el sistema. Los ajustes de Identidad avanzan en clase, en paralelo (decisión del 15 de diciembre).

Diagramas: `SmartPark_componentes_microservicios.drawio` y `SmartPark_DER_microservicios.drawio`.

## 2. Reglas entre servicios

1. Cada servicio accede solo a su propia base. No hay claves foráneas entre bases: se guarda el `id` de la persona o del usuario.
2. Parqueo valida al encargado con `GET /auth/perfil` de Identidad, que devuelve los roles vigentes.
3. El conductor ocasional usa la sesión QR de Parqueo. Su ingreso y su consulta no dependen de Identidad.
4. Al registrar una mensualidad, Parqueo comprueba en Identidad que la cuenta esté verificada (RF-21). En la entrada y la salida usa solo la placa y la vigencia guardadas en su base (RF-22).
5. Cada servicio lleva su propia auditoría (RNF-09).
6. Parqueo es el único dueño del estado de cada puesto y de su reserva. Mapas no conoce estados, placas ni estancias.
7. Parqueo obtiene de Mapas el plano y la cercanía, y conserva en memoria la última copia. Si Mapas deja de responder, sigue asignando puestos con esa copia.
8. Parqueo y Mapas identifican cada puesto por su código (por ejemplo, `B-12`), porque los `id` se generan por separado en cada base.

## 3. Roles

El sistema define **tres roles**:

| Rol | Quién lo otorga | Cómo accede | Qué puede hacer |
| :-- | :-- | :-- | :-- |
| `ENCARGADO` | Identidad | Usuario y contraseña | Operar el parqueadero: placas, puestos, pagos, salidas, cuentas, mensualidades, novedades y configuración |
| `CONDUCTOR_MENSUAL` | Identidad | Usuario y contraseña, con la cuenta verificada por correo | Lo mismo que el ocasional y, además, consultar sus datos y su mensualidad |
| `CONDUCTOR_OCASIONAL` | Parqueo, al abrir la sesión QR | Sesión temporal del QR, sin registro | Elegir destino, ver su puesto y ruta, confirmar la ocupación y reportar novedades, solo en su propia estancia |

`CONDUCTOR_OCASIONAL` no se asigna a ninguna cuenta, porque RF-13 establece que este conductor no necesita registrarse. Su rol vence al cerrarse la estancia (RF-04, RF-12). Por eso la tabla `rol` de Identidad contiene los dos roles con cuenta, y Parqueo aplica los tres en sus permisos.

Equivalencia con el taller: `ADMINISTRADOR` pasa a `ENCARGADO` y `LECTOR` pasa a `CONDUCTOR_MENSUAL`. `CONDUCTOR_OCASIONAL` es nuevo y se implementa en Parqueo.

## 4. Ajustes de Identidad

El Laboratorio 4 se entregó con la etiqueta `v0.3.0`; estos cambios son posteriores.

| Antes en `taller_cicd` | Cambio | Requisito | Estado |
| :-- | :-- | :-- | :-- |
| Roles `ADMINISTRADOR` y `LECTOR` | Renombrarlos según la sección 3 | RNF-03 | Por hacer |
| Registro público | Solo el encargado registra conductores mensuales | RF-13 | Hecho |
| Solo se listan cuentas | Crear, activar, habilitar y deshabilitar encargados; nadie deshabilita su propia cuenta | RF-24 | Hecho |
| `usuario.estado` es booleano | Estados «pendiente de activación», «habilitada» y «deshabilitada», calculados con `estado` y `correo_verificado` | RF-24 | Hecho |
| Sin encargado inicial | Crear el primero con datos semilla | RF-24 | Hecho: `encargado01` |
| Sin auditoría | Registrar usuario, fecha, hora y acción | RNF-09 | Hecho para las cuentas |
| Nombres `biblioteca` y README «Sistema Bibliotecario» | Renombrar a SmartPark | — | Hecho en los correos; faltan la base y el README |

Ya cumple: código de un solo uso con vencimiento de 10 minutos (RF-19, RNF-10), login con JWT y rutas protegidas por rol.

## 5. Extracción de Mapas

Se hace **antes de retomar la web** (decisión del 15 de diciembre). Avance en `odd/tasks/mapas.md`.

| Hoy | Cambio |
| :-- | :-- |
| Tablas `zona` y `cercania`, y coordenadas en `puesto`, dentro de `parqueo_db` | Pasan a `mapas_db` como `zona`, `ubicacion_puesto` y `cercania` |
| `puesto` con estado, radio y coordenadas | En Parqueo conserva código, estado y radio de validación, que es un valor configurable |
| `estancia.id_zona_destino` con clave foránea | Guarda el `id` de la zona, sin clave foránea |
| `MapaService` consulta la base de Parqueo | Consulta a Mapas y guarda la copia en memoria |
| Rutas calculadas en `web/src/mapa/plano.ts` | Las calcula Mapas y la web las dibuja |
| `GET /mapa` de Parqueo | Se mantiene: une el plano de Mapas con los estados, y la web no cambia |

Se acepta cuando las pruebas actuales de Parqueo siguen pasando, la asignación elige los mismos puestos y Parqueo asigna aunque Mapas se detenga después de cargar el plano.

## 6. Cronograma

| Semana | Carlos | Eduardo | Resultado demostrable |
| :-- | :-- | :-- | :-- |
| **S4** · 14–18 dic | Subir el Laboratorio 4. Base de Parqueo, simulación, placa, QR y asignación | Mapa con estados y selección de destino | Ingreso completo con puesto «En reserva» |
| **S5** · 4–8 ene | Confirmación, liberación a los 5 minutos, cobro y salida. Ajustes de Identidad | Rutas, confirmación, pago y login | Estancia de un conductor ocasional, de ingreso a salida |
| **S6** · 11–15 ene | Mapas y gateway | Novedades, pruebas completas y manual | Flujo ocasional y mensual de punta a punta |

**Riesgo:** S4 absorbe el trabajo de servidor de H-02 y H-03, que no está en el repositorio. Si el tiempo no alcanza, se recorta primero RF-14, de prioridad media. La extracción de Mapas no agrega funciones: si S6 no alcanza, el sistema funciona con Mapas dentro de Parqueo.

## 7. Estructura del repositorio

Después de entregar el Laboratorio 4:

```text
servicios/identidad/   (hoy taller_cicd/backend)
servicios/parqueo/
servicios/mapas/
gateway/
web/
docker-compose.yml
```

Al mover `taller_cicd` hay que actualizar las rutas de `.github/workflows/ci.yml` y agregar el CI de la web. Los de Parqueo y Mapas ya existen en `parqueo.yml` y `mapas.yml`.

## 8. Pendientes

- Corregir en `Grupo4_Taller2.1.md` el total de requisitos: el alcance llega a RF-23 y el KPI-02 cuenta 23, pero existen 24 (RF-24).
