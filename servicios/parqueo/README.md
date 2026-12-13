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

Las coordenadas están en metros desde la esquina superior izquierda del plano.

## Pruebas

```bash
npm run test:e2e
```

Usan PostgreSQL real. En cada ejecución se borra y se vuelve a crear solo `parqueo_test`.
