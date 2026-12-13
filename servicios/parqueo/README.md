# Parqueo

Microservicio de SmartPark para el parqueadero. Tiene su propia base, `parqueo_db`, y no depende de `taller_cicd`.

## Ejecutar

```bash
cp .env.example .env      # cambiar DB_PASSWORD
docker compose up -d      # PostgreSQL en el puerto 5436
npm install
npm run start:dev         # http://localhost:3001
```

La primera vez, Docker crea `parqueo_db` con el plano (4 zonas y 18 puestos) y la base vacía `parqueo_test`.

## Endpoints

| Método | Ruta | Descripción |
| :-- | :-- | :-- |
| GET | `/mapa` | Zonas, puestos con su estado y totales por estado. Público, sin datos de conductores |
| POST | `/simulacion/lectura-entrada` | Encargado. Simula la lectura de la cámara: `{ "placa": "DEM-1234" }` |
| POST | `/simulacion/talanquera-entrada` | Encargado. Registra el ingreso: `{ "id_estancia": "…" }` |
| GET | `/entrada/en-espera` | Encargado. Solicitudes con la placa por corregir |
| PATCH | `/entrada/:id/placa` | Encargado. Corrige la placa: `{ "placa": "DEM-1234" }` |
| PATCH | `/entrada/:id/provisional` | Encargado. Vehículo sin placa: `{ "descripcion": "Kia Rio rojo" }` |
| POST | `/entrada/:id/placa-incorrecta` | Encargado. «Esta no es mi placa» desde la pantalla de la entrada |
| POST | `/entrada/:id/qr` | Encargado. Emite el token que se muestra como QR |
| POST | `/conductor/sesion` | Conductor. Abre la sesión al escanear el QR |
| POST | `/conductor/destino` | Conductor. Elige el bloque y recibe el puesto más cercano: `{ "id_zona": "…" }` |
| GET | `/conductor/estancia` | Conductor. Su estancia |
| POST | `/conductor/placa-incorrecta` | Conductor. «Esta no es mi placa» desde el celular |

## Acceso

Todas las rutas protegidas usan `Authorization: Bearer <token>`.

- **Encargado:** el token es el JWT de Identidad. Parqueo lo valida con `GET /auth/perfil` (`IDENTIDAD_URL`) y exige el rol `ROL_ENCARGADO`.
- **Conductor:** el token es el del QR. Da acceso solo a su estancia.

Las coordenadas están en metros desde la esquina superior izquierda del plano.

## Reglas de la reserva

- El orden de cercanía de cada bloque está en la tabla `cercania`, tomado del prototipo.
- La reserva dura `minutos_reserva` de la tarifa vigente (5 por defecto). Si el vehículo no ingresa, se cancela y el puesto vuelve a «Disponible».
- Si el acceso del conductor terminó, la respuesta 401 trae `codigo`: `PARQUEADERO_LLENO` o `RESERVA_CANCELADA`.

## Cambios en la base

Los archivos de `database/` se aplican solo al crear el volumen. Después de agregar uno, recrear la base de desarrollo (se pierden sus datos):

```bash
docker compose down -v && docker compose up -d
```

## Pruebas

```bash
npm run test:e2e
```

Usan PostgreSQL real. En cada ejecución se borra y se vuelve a crear solo `parqueo_test`.
