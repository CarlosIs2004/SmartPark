# Mapas

Microservicio de SmartPark en Python con FastAPI, para el plano del parqueadero: zonas, ubicación de cada puesto y orden de cercanía por destino (RF-05) y rutas hasta cada puesto (RF-07, RF-14). Tiene su propia base, `mapas_db`. No conoce estados de puestos, placas ni estancias: eso es de Parqueo.

Parqueo y Mapas identifican cada puesto por su código (por ejemplo, `B-12`), porque los `id` se generan por separado en cada base.

## Ejecutar

Requiere Python 3.14. Cree el archivo `.env` con estos valores:

```ini
DB_HOST=127.0.0.1
DB_PORT=5437
DB_USER=mapas
DB_PASSWORD=elija_una_clave
DB_NAME=mapas_db
```

```bash
docker compose up -d      # PostgreSQL en el puerto 5437
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 3002 --env-file .env   # http://localhost:3002
```

FastAPI publica la documentación interactiva de la API en `http://localhost:3002/docs`.

La primera vez, Docker crea `mapas_db` con el plano (4 zonas y 18 puestos) y la base vacía `mapas_test`.

## Endpoints

| Método | Ruta | Descripción |
| :-- | :-- | :-- |
| GET | `/plano` | Zonas activas, ubicación de los 18 puestos y `cercania`: para cada zona destino, los códigos de puesto del más cercano al más lejano. Público |
| GET | `/rutas/{codigo}` | Ruta por los carriles hasta el lado abierto del puesto (RF-07, RF-14), en metros, con `largo_m`. Sin `?x=&y=` parte de la entrada. 404 si el puesto no existe. Público |

## Código

| Archivo | Contenido |
| :-- | :-- |
| `app/main.py` | Aplicación, arranque y formato de los errores |
| `app/base.py` | Conexiones a `mapas_db` |
| `app/plano.py` | `GET /plano` |
| `app/rutas.py` | `GET /rutas/{codigo}` |
| `app/geometria.py` | Cálculo de la ruta por los carriles, sin base ni HTTP |

## Cambios en la base

Los archivos de `database/` se ejecutan solo con el volumen vacío. Para aplicar un cambio: `docker compose down -v && docker compose up -d`.

## Pruebas

```bash
pytest
ruff check . && ruff format --check .
```

Usan PostgreSQL real. En cada ejecución se borra y se vuelve a crear solo `mapas_test`.
