def m(unidades):
    """Same cases as web/src/base.test.ts, in metres, not plan units (4.4 = 1 m)."""
    return round(unidades / 4.4, 2)


def test_r01_sin_origen_parte_de_la_entrada_y_llega_por_los_carriles(cliente):
    respuesta = cliente.get("/rutas/B-12")

    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "codigo": "B-12",
        "puntos": [
            {"x": m(62), "y": m(458)},
            {"x": m(62), "y": m(371)},
            {"x": m(6), "y": m(371)},
            {"x": m(6), "y": m(163)},
            {"x": m(148.5), "y": m(163)},
            {"x": m(148.5), "y": m(186)},
        ],
        "largo_m": m(87 + 56 + 208 + 142.5 + 23),
    }


def test_r02_no_pasa_por_el_pasillo_si_ya_esta_en_el_carril_del_puesto(cliente):
    respuesta = cliente.get("/rutas/B-12", params={"x": 176 / 4.4, "y": 39 / 4.4})

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert len(cuerpo["puntos"]) == 4
    assert cuerpo["puntos"][0] == {"x": m(176), "y": m(39)}
    assert cuerpo["largo_m"] == m(124 + 27.5 + 23)


def test_r03_responde_404_si_el_puesto_no_esta_en_el_plano(cliente):
    respuesta = cliente.get("/rutas/Z-99")

    assert respuesta.status_code == 404
    assert respuesta.json() == {
        "message": "Puesto no encontrado",
        "error": "Not Found",
        "statusCode": 404,
    }


def test_r04_rechaza_un_origen_incompleto_o_no_numerico(cliente):
    solo = cliente.get("/rutas/B-12?x=10")
    assert solo.status_code == 400
    assert solo.json()["message"] == "Envíe x e y juntos"

    for texto in ("diez", "NaN", "Infinity"):
        malo = cliente.get(f"/rutas/B-12?x={texto}&y=5")
        assert malo.status_code == 400
        # A list, as the other services answer validation errors.
        assert isinstance(malo.json()["message"], list)
