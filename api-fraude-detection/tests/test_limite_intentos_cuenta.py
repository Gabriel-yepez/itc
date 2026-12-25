"""Con la sesión abierta tampoco se puede adivinar la contraseña: cambiarla y desactivar el doble
factor comparten el tope de intentos del inicio de sesión (3 en las pruebas)."""

import pytest
from sqlalchemy import Engine, text

from .conftest import ADMIN_CLAVE, ADMIN_USUARIO, crear_usuario_listo
from .test_doble_factor_auditoria_cifrado import _activar_doble_factor, _codigo, _csrf, _eventos, _login

CLAVE = "clave-analista-segura-1"
NUEVA = "otra-clave-bien-larga-2"


def _cambiar(cliente, csrf, actual, nueva=NUEVA):
    cuerpo = {"contrasena_actual": actual, "contrasena_nueva": nueva}
    return cliente.post("/auth/cambiar-contrasena", json=cuerpo, headers=csrf)


def _desactivar(cliente, contrasena, codigo):
    cuerpo = {"contrasena": contrasena, "codigo": codigo}
    return cliente.post("/auth/segundo-factor/desactivar", json=cuerpo, headers=_csrf(cliente))


def _olvidar_codigos_usados(bd: Engine) -> None:
    """El código de ahora vuelve a servir: así la prueba no espera 30 s al siguiente."""
    with bd.begin() as conexion:
        conexion.execute(text("UPDATE usuarios SET totp_ultimo_paso = NULL"))


@pytest.fixture
def con_sesion(cliente, admin, bd_limpia: Engine):
    """Analista con doble factor y la sesión abierta; devuelve (cliente, secreto)."""
    propio, _ = crear_usuario_listo(cliente, admin, "ana", CLAVE)
    secreto, _ = _activar_doble_factor(propio, "ana", CLAVE)
    _olvidar_codigos_usados(bd_limpia)
    _login(propio, "ana", CLAVE)
    assert propio.post("/auth/segundo-factor", json={"codigo": _codigo(secreto)}).status_code == 200
    _olvidar_codigos_usados(bd_limpia)
    return propio, secreto


def test_cambiar_contrasena_se_bloquea_tras_varios_fallos(cliente, admin, bd_limpia):
    estados = [_cambiar(cliente, admin, f"incorrecta-numero-{i}").status_code for i in range(3)]
    assert estados == [401, 401, 401]
    # Agotado el cupo, ni la contraseña correcta se evalúa.
    r = _cambiar(cliente, admin, ADMIN_CLAVE)
    assert r.status_code == 429 and "Demasiados intentos" in r.json()["detail"]
    assert ("acceso_bloqueado", "advertencia", ADMIN_USUARIO) in _eventos(bd_limpia)
    # La sesión sigue abierta: el bloqueo es de intentos, no de trabajo.
    assert cliente.get("/auth/sesion").status_code == 200


def test_el_cupo_es_el_mismo_que_el_del_login(cliente, admin):
    for i in range(3):
        _cambiar(cliente, admin, f"incorrecta-numero-{i}")
    assert _login(cliente).status_code == 429


def test_los_fallos_del_login_cuentan_al_cambiar_la_contrasena(cliente, admin):
    for i in range(3):
        assert _login(cliente, clave=f"incorrecta-numero-{i}").status_code == 401
    assert _cambiar(cliente, admin, ADMIN_CLAVE).status_code == 429


def test_acertar_limpia_los_fallos_y_repetir_la_misma_no_cuenta(cliente, admin, bd_limpia):
    for _ in range(4):  # contraseña correcta, nueva inválida: no es adivinar
        assert _cambiar(cliente, admin, ADMIN_CLAVE, ADMIN_CLAVE).status_code == 400
    assert _cambiar(cliente, admin, "incorrecta-numero-1").status_code == 401
    assert _cambiar(cliente, admin, "incorrecta-numero-2").status_code == 401
    assert _cambiar(cliente, admin, ADMIN_CLAVE).status_code == 204
    with bd_limpia.connect() as conexion:
        assert conexion.execute(text("SELECT count(*) FROM intentos_acceso")).scalar_one() == 0


def test_desactivar_segundo_factor_se_bloquea_tras_varios_fallos(con_sesion, bd_limpia):
    cliente, secreto = con_sesion
    assert _desactivar(cliente, "incorrecta-numero-1", _codigo(secreto)).status_code == 401
    assert _desactivar(cliente, CLAVE, "000000").status_code == 401
    assert _desactivar(cliente, "incorrecta-numero-2", "000000").status_code == 401
    # Con contraseña y código correctos tampoco: el cupo ya se agotó y sigue activo.
    assert _desactivar(cliente, CLAVE, _codigo(secreto)).status_code == 429
    assert cliente.get("/auth/sesion").json()["usuario"]["segundo_factor_activo"] is True
    eventos = _eventos(bd_limpia)
    assert eventos.count(("segundo_factor_desactivacion_fallida", "advertencia", "ana")) == 3
    assert ("acceso_bloqueado", "advertencia", "ana") in eventos


def test_desactivar_con_un_fallo_previo_funciona_y_lo_limpia(con_sesion, bd_limpia):
    cliente, secreto = con_sesion
    assert _desactivar(cliente, "incorrecta-numero-1", _codigo(secreto)).status_code == 401
    assert _desactivar(cliente, CLAVE, _codigo(secreto)).status_code == 204
    with bd_limpia.connect() as conexion:
        assert conexion.execute(text("SELECT count(*) FROM intentos_acceso")).scalar_one() == 0
