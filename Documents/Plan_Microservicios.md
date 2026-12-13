# SmartPark: plan de microservicios

Grupo 4 · 13 de diciembre de 2026 · Complementa a `Grupo4_Taller2.1.md`

## 1. Decisión

El sistema final tendrá **dos microservicios** y un API Gateway. El backend de `taller_cicd` es el primero de ellos.

| Pieza | Responsabilidad | Base de datos | Estado |
| :-- | :-- | :-- | :-- |
| **API Gateway** | Entrada única; solo enruta | No tiene | Por hacer |
| **Identidad** | Personas, cuentas, roles, login y código por correo: RF-13, RF-19, RF-24, RNF-03 | `identidad_db` | Base hecha en `taller_cicd`; faltan los ajustes de la sección 4 |
| **Parqueo** | Los demás RF: ingreso, QR, puestos, mapa, cobro, salida, mensualidades, novedades y simulación | `parqueo_db` | Por hacer |

**Por qué dos:** estancias, puestos y cobro cambian juntos y necesitan una misma transacción. Separarlos obligaría a coordinar fallos entre servicios, un costo alto para dos personas.

**Mapas** se construye como módulo aislado dentro de Parqueo y puede extraerse como tercer microservicio si el avance lo permite.

Diagramas: `SmartPark_componentes_microservicios.drawio` y `SmartPark_DER_microservicios.drawio`.

## 2. Reglas entre servicios

1. Cada servicio accede solo a su propia base. No hay claves foráneas entre bases: se guarda el `id` de la persona o del usuario.
2. Parqueo valida al encargado con `GET /auth/perfil` de Identidad, que devuelve los roles vigentes.
3. El conductor ocasional usa la sesión QR de Parqueo. Su ingreso y su consulta no dependen de Identidad.
4. Al registrar una mensualidad, Parqueo comprueba en Identidad que la cuenta esté verificada (RF-21). En la entrada y la salida usa solo la placa y la vigencia guardadas en su base (RF-22).
5. Cada servicio lleva su propia auditoría (RNF-09).
6. Los demás módulos de Parqueo usan Mapas a través de su servicio, sin consultar sus coordenadas ni distancias en la base.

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

Se hacen **después de entregar el Laboratorio 4**, porque sus pruebas usan los roles actuales.

| Hoy en `taller_cicd` | Cambio | Requisito |
| :-- | :-- | :-- |
| Roles `ADMINISTRADOR` y `LECTOR` | Renombrarlos según la sección 3 | RNF-03 |
| Registro público | Solo el encargado registra conductores mensuales | RF-13 |
| Solo se listan cuentas | Crear, activar, habilitar y deshabilitar encargados; nadie deshabilita su propia cuenta | RF-24 |
| `usuario.estado` es booleano | Estados «pendiente de activación», «habilitada» y «deshabilitada» | RF-24 |
| Sin encargado inicial | Crear el primero con datos semilla | RF-24 |
| Sin auditoría | Registrar usuario, fecha, hora y acción | RNF-09 |
| Nombres `biblioteca` y README «Sistema Bibliotecario» | Renombrar a SmartPark | — |

Ya cumple: código de un solo uso con vencimiento de 10 minutos (RF-19, RNF-10), login con JWT y rutas protegidas por rol.

## 5. Cronograma

| Semana | Carlos | Eduardo | Resultado demostrable |
| :-- | :-- | :-- | :-- |
| **S4** · 14–18 dic | Subir el Laboratorio 4. Base de Parqueo, simulación, placa, QR y asignación | Mapa con estados y selección de destino | Ingreso completo con puesto «En reserva» |
| **S5** · 4–8 ene | Confirmación, liberación a los 5 minutos, cobro y salida. Ajustes de Identidad | Rutas, confirmación, pago y login | Estancia de un conductor ocasional, de ingreso a salida |
| **S6** · 11–15 ene | Mensualidades, gateway y auditoría | Novedades, pruebas completas y manual | Flujo ocasional y mensual de punta a punta |

**Riesgo:** S4 absorbe el trabajo de servidor de H-02 y H-03, que no está en el repositorio. Si el tiempo no alcanza, se recortan primero RF-14 y RF-23, los únicos RF de prioridad media.

## 6. Estructura del repositorio

Después de entregar el Laboratorio 4:

```text
servicios/identidad/   (hoy taller_cicd/backend)
servicios/parqueo/
gateway/
web/
docker-compose.yml
```

Al mover `taller_cicd` hay que actualizar las rutas de `.github/workflows/ci.yml` y agregar los trabajos de Parqueo.

## 7. Pendientes

- Corregir en `Grupo4_Taller2.1.md` el total de requisitos: el alcance llega a RF-23 y el KPI-02 cuenta 23, pero existen 24 (RF-24).
- Definir cómo obtiene su contraseña el conductor mensual. Propuesta: la define al ingresar el código de verificación.
- Confirmar si las pantallas y el mapa de Eduardo están en otro repositorio.
