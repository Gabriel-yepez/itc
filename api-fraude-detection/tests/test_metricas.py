"""Métricas del panel: totales por periodo, niveles de riesgo y análisis por revisar."""

from datetime import timedelta

import pytest
from sqlalchemy import text

from api_fraude_detection.modelos.dominio.entidades import ahora

from .conftest import crear_usuario_listo, montos_benford

CLAVE = "clave-analista-segura-1"


@pytest.fixture
def crear(bd_limpia):
    """Crea un análisis por la API y le fija el nivel, el volumen y la antigüedad."""

    def _crear(cliente, csrf, puntaje=0, nivel="bajo", operaciones=1000, dias=0, descripcion="") -> int:
        cuerpo = {"transacciones": [{"monto": str(m)} for m in montos_benford(3)], "descripcion": descripcion}
        r = cliente.post("/analisis", json=cuerpo, headers=csrf)
        assert r.status_code == 201, r.text
        with bd_limpia.begin() as conexion:
            conexion.execute(
                text(
                    "UPDATE analisis SET puntaje = :p, nivel_riesgo = :n, total_transacciones = :t,"
                    " creado_en = :c WHERE id = :id"
                ),
                {
                    "p": puntaje,
                    "n": nivel,
                    "t": operaciones,
                    "c": ahora() - timedelta(days=dias),
                    "id": r.json()["id"],
                },
            )
        return r.json()["id"]

    return _crear


def test_sin_analisis_todo_es_cero_y_la_serie_esta_completa(cliente, admin):
    m = cliente.get("/analisis/metricas").json()
    assert (m["total"], m["operaciones"], m["por_revisar"]) == (0, 0, 0)
    assert m["niveles"] == {"bajo": 0, "medio": 0, "alto": 0, "critico": 0, "sin_datos": 0}
    assert len(m["serie"]) == 30 and all(p["total"] == 0 for p in m["serie"])
    assert m["recientes_por_revisar"] == []


def test_resume_los_analisis_del_periodo(cliente, admin, crear):
    critico = crear(cliente, admin, 85, "critico", 1200, descripcion="Nómina")
    alto = crear(cliente, admin, 54, "alto", 1500, dias=2)
    crear(cliente, admin, 30, "medio", 500, dias=2)
    crear(cliente, admin, 0, "bajo", 1000)
    crear(cliente, admin, 0, "bajo", 118)  # menos operaciones que el mínimo: no se pudo evaluar
    crear(cliente, admin, 90, "critico", 9999, dias=45)  # fuera del periodo

    m = cliente.get("/analisis/metricas", params={"periodo": "30d"}).json()

    assert m["total"] == 5
    assert m["operaciones"] == 1200 + 1500 + 500 + 1000 + 118
    assert m["por_revisar"] == 2
    assert m["niveles"] == {"bajo": 1, "medio": 1, "alto": 1, "critico": 1, "sin_datos": 1}
    assert [a["id"] for a in m["recientes_por_revisar"]] == [critico, alto]
    assert m["recientes_por_revisar"][0]["descripcion"] == "Nómina"
    assert sum(p["total"] for p in m["serie"]) == 5
    assert (m["serie"][-1]["total"], m["serie"][-1]["por_revisar"]) == (3, 1)
    assert (m["serie"][-3]["total"], m["serie"][-3]["por_revisar"]) == (2, 1)


@pytest.mark.parametrize(
    ("periodo", "unidad", "tramos"), [("30d", "dia", 30), ("90d", "semana", 13), ("12m", "mes", 12)]
)
def test_cada_periodo_se_agrupa_en_tramos_legibles(cliente, admin, crear, periodo, unidad, tramos):
    crear(cliente, admin)
    crear(cliente, admin, dias=20)
    crear(cliente, admin, dias=500)
    m = cliente.get("/analisis/metricas", params={"periodo": periodo}).json()
    assert m["unidad"] == unidad
    assert len(m["serie"]) == tramos
    # Lo que suma la serie es lo que dice el total: ningún análisis cae fuera de un tramo.
    assert sum(p["total"] for p in m["serie"]) == m["total"] == 2


def test_el_analista_solo_ve_lo_suyo(cliente, admin, crear):
    ajeno = crear(cliente, admin, 85, "critico", descripcion="Reservado")
    propio, csrf = crear_usuario_listo(cliente, admin, "ana", CLAVE)
    suyo = crear(propio, csrf, 54, "alto", 700)

    m = propio.get("/analisis/metricas").json()
    assert (m["total"], m["operaciones"], m["niveles"]["critico"]) == (1, 700, 0)
    assert [a["id"] for a in m["recientes_por_revisar"]] == [suyo]
    assert {a["id"] for a in cliente.get("/analisis/metricas").json()["recientes_por_revisar"]} == {
        ajeno,
        suyo,
    }


def test_el_historial_dice_lo_mismo_que_las_metricas(cliente, admin, crear):
    crear(cliente, admin, 0, "bajo", 1000)
    crear(cliente, admin, 0, "bajo", 118)
    crear(cliente, admin, 40, "alto", 118)  # con pocas operaciones, pero algo encontró
    lista = cliente.get("/analisis").json()
    assert [a["datos_suficientes"] for a in lista] == [True, False, True]
    assert cliente.get("/analisis/metricas").json()["niveles"]["sin_datos"] == 1


def test_exige_sesion_y_un_periodo_conocido(cliente, admin):
    assert cliente.get("/analisis/metricas", params={"periodo": "1000y"}).status_code == 422
    cliente.cookies.clear()
    assert cliente.get("/analisis/metricas").status_code == 401
