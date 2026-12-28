# Web

Frontend de SmartPark: pantalla de la entrada, aplicación del conductor y panel del encargado. React 19, React Router, Vite y TypeScript. Toma el aspecto y los flujos de `Documents/SmartPark_prototipo_navegable.html`.

## Ejecutar

Necesita Parqueo en el puerto 3001 (ver `servicios/parqueo/README.md`) e Identidad en el 3000.

```bash
npm install
npm run dev            # http://localhost:5173
```

Vite reenvía `/api/identidad` a `IDENTIDAD_URL` (3000) y `/api/parqueo` a `PARQUEO_URL` (3001), los mismos prefijos que usará el API Gateway.

Sin la Identidad real se puede usar el sustituto de pruebas, con cuentas fijas en memoria:

```bash
node e2e/identidad-simulada.mjs
```

| Usuario | Contraseña | Rol |
| :-- | :-- | :-- |
| `encargado01` | `smartpark1` | ENCARGADO |
| `mensual01` | `smartpark1` | CONDUCTOR_MENSUAL, verificado |
| `sinverificar` | La define al activarla | CONDUCTOR_MENSUAL, sin verificar; código `123456` |

Con el sustituto, Parqueo debe correr con `ROL_ENCARGADO=ENCARGADO`. Con la Identidad de `taller_cicd`, que aún llama `ADMINISTRADOR` al encargado, use `ROL_ENCARGADO=ADMINISTRADOR`.

## Rutas

| Ruta | Pantalla | Acceso |
| :-- | :-- | :-- |
| `/` | P-00 Inicio | Público |
| `/c#<token>` | Abre la estancia del QR; el token sale de la barra de direcciones | QR |
| `/estancia` | P-01, P-02, P-03, P-07, P-13: destino, puesto, ruta, confirmación, novedades, pago | QR |
| `/cuenta` | P-00 y P-08 del conductor mensual: inicio de sesión, primer ingreso con el código y mensualidad | Cuenta de Identidad |
| `/entrada` | P-12 Pantalla junto a la talanquera | Encargado |
| `/panel` | P-09 Panel general: mapa con placas, vehículos dentro, alertas y novedades, registro de acciones | Encargado |
| `/panel/placas` | P-04 Corrección de placa, identificador provisional y planilla de contingencia | Encargado |
| `/panel/pagos` | P-05 Detener el tiempo y cobrar | Encargado |
| `/panel/salidas` | P-06 Lectura de salida y salida manual | Encargado |
| `/panel/mensuales` | Mensualidades, cuentas y registro de conductores (RF-13) | Encargado |
| `/panel/encargados` | P-11 Cuentas de encargado: crear, habilitar, deshabilitar y registro de cambios (RF-24) | Encargado |
| `/panel/simulacion` | RF-20 Cámaras y talanquera simuladas | Encargado |
| `/panel/configuracion` | Tarifa, tiempos y radio | Encargado |

La sesión del encargado se comparte entre la pestaña del panel y la de la entrada. La del conductor mensual es aparte.

## Demostración rápida

1. Abra `/panel`, ingrese como `encargado01` y vaya a «Simulación de eventos». Lea una placa.
2. Abra `/entrada` en otra pestaña: muestra la placa y el QR. El enlace del QR también está en el atributo `data-enlace`.
3. Abra ese enlace en otra ventana (o escanéelo con el celular en la misma red, con `npm run dev`): elija un bloque.
4. En «Simulación», levante la talanquera. En el celular, lleve el auto al puesto y espere un minuto quieto: se activa «Estacioné aquí».
5. Cobre en «Estancia y pago» y autorice la salida en «Validación y cierre de salida».

## Pruebas

```bash
npm test               # unitarias (Vitest)
npm run test:e2e       # navegador (Playwright con Chrome instalado)
```

`test:e2e` levanta el sustituto de Identidad y la web; Parqueo tiene que estar corriendo con su base. Recorre el flujo del conductor ocasional de punta a punta (incluye el minuto quieto, por eso tarda), la placa corregida con salida manual, el conductor mensual y el acceso ajeno (CP-06). En GitHub Actions lo ejecuta `.github/workflows/web.yml`.
