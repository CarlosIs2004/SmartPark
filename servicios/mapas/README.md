# Mapas

Microservicio de SmartPark para el plano del parqueadero: zonas, ubicación de cada puesto y orden de cercanía por destino (RF-05). Tiene su propia base, `mapas_db`. No conoce estados de puestos, placas ni estancias: eso es de Parqueo.

Parqueo y Mapas identifican cada puesto por su código (por ejemplo, `B-12`), porque los `id` se generan por separado en cada base.

## Ejecutar

```bash
cp .env.example .env      # cambiar DB_PASSWORD
docker compose up -d      # PostgreSQL en el puerto 5437
npm install
npm run start:dev         # http://localhost:3002
```

La primera vez, Docker crea `mapas_db` con el plano (4 zonas y 18 puestos) y la base vacía `mapas_test`.

## Endpoints

| Método | Ruta | Descripción |
| :-- | :-- | :-- |
| GET | `/plano` | Zonas activas, ubicación de los 18 puestos y `cercania`: para cada zona destino, los códigos de puesto del más cercano al más lejano. Público |

## Cambios en la base

Los archivos de `database/` se ejecutan solo con el volumen vacío. Para aplicar un cambio: `docker compose down -v && docker compose up -d`.

## Pruebas

```bash
npm run test:e2e
```

Usan PostgreSQL real. En cada ejecución se borra y se vuelve a crear solo `mapas_test`.
