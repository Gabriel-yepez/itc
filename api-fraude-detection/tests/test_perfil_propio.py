"""Gestión del propio perfil: nombre visible y qué se informa de la cuenta."""

import pytest
from sqlalchemy import text

from .conftest import crear_usuario_listo

CLAVE = "clave-analista-segura-1"


def test_el_usuario_cambia_su_nombre_visible(cliente, admin):
    propio, csrf = crear_usuario_listo(cliente, admin, "ana", CLAVE)
    assert propio.get("/auth/sesion").json()["usuario"]["nombre"] == ""

    r = propio.patch("/auth/perfil", json={"nombre": "  Ana   María Pérez "}, headers=csrf)

    assert r.status_code == 200, r.text
    assert r.json()["nombre"] == "Ana María Pérez"
    assert r.json()["nombre_usuario"] == "ana"  # con lo que ingresa no cambia
    # La sesión sigue abierta y lo recuerda.
    assert propio.get("/auth/sesion").json()["usuario"]["nombre"] == "Ana María Pérez"


def test_el_nombre_se_puede_quitar(cliente, admin):
    cliente.patch("/auth/perfil", json={"nombre": "Admin"}, headers=admin)
    r = cliente.patch("/auth/perfil", json={"nombre": "   "}, headers=admin)
    assert r.status_code == 200 and r.json()["nombre"] == ""


@pytest.mark.parametrize("nombre", ["x" * 81, "Ana\nPérez", "Ana\u202ePérez", "Ana\x00"])
def test_rechaza_nombres_largos_o_con_caracteres_invisibles(cliente, admin, nombre):
    assert cliente.patch("/auth/perfil", json={"nombre": nombre}, headers=admin).status_code == 422


@pytest.mark.parametrize("extra", [{"rol": "admin"}, {"nombre_usuario": "otro"}, {"activo": True}, {"id": 1}])
def test_no_permite_cambiar_el_rol_ni_otra_cuenta(cliente, admin, extra):
    propio, csrf = crear_usuario_listo(cliente, admin, "ana", CLAVE)
    r = propio.patch("/auth/perfil", json={"nombre": "Ana", **extra}, headers=csrf)
    assert r.status_code == 422
    assert propio.get("/auth/sesion").json()["usuario"]["rol"] == "analista"


def test_exige_sesion_y_csrf(cliente, admin):
    assert cliente.patch("/auth/perfil", json={"nombre": "Ana"}).status_code == 403
    cliente.cookies.clear()
    assert cliente.patch("/auth/perfil", json={"nombre": "Ana"}, headers=admin).status_code == 401


def test_queda_auditado_sin_guardar_el_nombre(cliente, admin, bd_limpia):
    cliente.patch("/auth/perfil", json={"nombre": "Ana Pérez"}, headers=admin)
    # Guardar lo mismo no es un cambio.
    cliente.patch("/auth/perfil", json={"nombre": "Ana Pérez"}, headers=admin)
    with bd_limpia.connect() as conexion:
        eventos = conexion.execute(
            text(
                "SELECT nombre_usuario, detalle FROM eventos_auditoria"
                " WHERE tipo = 'perfil_propio_actualizado'"
            )
        ).all()
    # El registro es inmutable: un dato personal guardado ahí no se podría borrar.
    assert eventos == [("admin", {})]


def test_informa_si_el_segundo_factor_es_obligatorio(cliente, admin):
    # En estas pruebas no se exige a los administradores (ver conftest).
    assert cliente.get("/auth/sesion").json()["usuario"]["segundo_factor_obligatorio"] is False
