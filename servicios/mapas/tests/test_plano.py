import psycopg
import pytest

CODIGOS = [
    *(f"A-{n:02}" for n in range(1, 7)),
    *(f"B-{n}" for n in range(10, 16)),
    *(f"C-{n:02}" for n in range(1, 7)),
]


@pytest.fixture
def plano(cliente):
    def pedir():
        respuesta = cliente.get("/plano")
        assert respuesta.status_code == 200
        return respuesta.json()

    return pedir


def id_de(plano, nombre):
    return next(z["id_zona"] for z in plano["zonas"] if z["nombre"] == nombre)


def test_p01_devuelve_las_4_zonas_activas_y_los_18_puestos_ordenados(plano):
    cuerpo = plano()

    assert [z["nombre"] for z in cuerpo["zonas"]] == [
        "Bloque A",
        "Bloque B",
        "Bloque C",
        "Vestíbulo",
    ]
    assert [p["codigo"] for p in cuerpo["puestos"]] == CODIGOS


def test_p02_entrega_coordenadas_numericas_en_metros_sin_estados_ni_placas(plano):
    cuerpo = plano()

    assert cuerpo["puestos"][8] == {
        "codigo": "B-12",
        "zona": "Bloque B",
        "coord_x": 33.75,
        "coord_y": 48.86,
    }
    assert cuerpo["zonas"][3] == {
        "id_zona": id_de(cuerpo, "Vestíbulo"),
        "nombre": "Vestíbulo",
        "es_destino": False,
        "coord_x": 60.91,
        "coord_y": 95,
    }


def test_p03_entrega_el_orden_de_cercania_de_cada_destino_por_codigo(plano):
    cuerpo = plano()
    bloque_b = cuerpo["cercania"][id_de(cuerpo, "Bloque B")]

    assert bloque_b[:3] == ["B-12", "B-13", "B-11"]
    assert sorted(bloque_b) == CODIGOS
    assert cuerpo["cercania"][id_de(cuerpo, "Bloque C")][:2] == ["A-05", "A-06"]
    assert id_de(cuerpo, "Vestíbulo") not in cuerpo["cercania"]


def test_p04_omite_las_zonas_inactivas_y_su_cercania(plano, db):
    db.execute("UPDATE zona SET estado = 'INACTIVA' WHERE nombre = 'Bloque C'")
    try:
        cuerpo = plano()

        assert "Bloque C" not in [z["nombre"] for z in cuerpo["zonas"]]
        assert len(cuerpo["cercania"]) == 2
        assert len(cuerpo["puestos"]) == 18
    finally:
        db.execute("UPDATE zona SET estado = 'ACTIVA' WHERE nombre = 'Bloque C'")


def test_p05_la_base_rechaza_un_puesto_de_cercania_que_no_existe(plano, db):
    zona = id_de(plano(), "Bloque A")

    with pytest.raises(
        psycopg.errors.ForeignKeyViolation, match="cercania_codigo_puesto_fkey"
    ):
        db.execute(
            "INSERT INTO cercania (id_zona, codigo_puesto, orden) "
            "VALUES (%s, 'Z-99', 99)",
            [zona],
        )
