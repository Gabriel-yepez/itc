"""El análisis dice QUÉ operaciones revisar, no solo que el conjunto se ve raro."""

import json
from datetime import date
from decimal import Decimal

from sqlalchemy import Engine, text

from api_fraude_detection.modelos.dominio.detector import MAX_OPERACIONES_SENALADAS, DetectorBenford
from api_fraude_detection.modelos.dominio.parametros import (
    Canal,
    CriterioAgrupacion,
    ParametrosDeteccion,
    PruebaBenford,
    UmbralVigilado,
)
from api_fraude_detection.modelos.dominio.resultados import ResultadoAnalisis
from api_fraude_detection.modelos.dominio.transacciones import Transaccion

from .conftest import montos_benford, montos_inventados

UMBRAL = UmbralVigilado(nombre="Tope interno", monto=Decimal(10_000), tolerancia_pct=10)


def _txs(montos, **campos) -> list[Transaccion]:
    return [Transaccion(monto=m, **campos) for m in montos]


def _analizar(transacciones, **parametros) -> ResultadoAnalisis:
    return DetectorBenford().analizar(transacciones, ParametrosDeteccion(**parametros))


def _senales(operacion) -> set[str]:
    return {m.senal for m in operacion.motivos}


def test_sin_senales_no_se_senala_ninguna_operacion():
    resultado = _analizar(_txs(montos_benford(5000)), z_critico=10)
    assert resultado.operaciones_senaladas == [] and resultado.total_senaladas == 0


def test_senala_las_operaciones_bajo_el_umbral_con_sus_datos():
    normales = _txs([Decimal("123.45")] * 20)
    fraccionadas = [
        Transaccion(
            id=f"R{i}", monto=Decimal(9500 + i), cuenta="C-1", canal=Canal.EFECTIVO, fecha=date(2026, 1, 2)
        )
        for i in range(6)
    ]
    resultado = _analizar(normales + fraccionadas, umbrales_vigilados=[UMBRAL])

    assert resultado.total_senaladas == 6
    assert {o.id for o in resultado.operaciones_senaladas} == {f"R{i}" for i in range(6)}
    primera = resultado.operaciones_senaladas[0]
    # A igualdad de señales, primero la de mayor monto. La fila permite hallarla en el archivo.
    assert (primera.id, primera.monto, primera.cuenta, primera.fila) == ("R5", Decimal(9505), "C-1", 26)
    assert (primera.canal, primera.fecha) == (Canal.EFECTIVO, date(2026, 1, 2))
    assert [(m.senal, m.umbral, m.digito) for m in primera.motivos] == [("umbral", "Tope interno", None)]


def test_una_senal_sin_alerta_no_senala_operaciones():
    # Cuatro bajo el umbral: por debajo de `minimo_transacciones_banda` (5) no hay alerta.
    resultado = _analizar(_txs([Decimal(9500)] * 4), umbrales_vigilados=[UMBRAL], multiplo_redondo=1000)
    assert resultado.umbrales[0].alerta is False
    assert resultado.operaciones_senaladas == []


def test_primero_las_que_reunen_mas_senales_distintas():
    # Todas redondas; solo las de 9.500 están además bajo el umbral, aunque haya otras mayores.
    resultado = _analizar(_txs([Decimal(80_000)] * 10 + [Decimal(9_500)] * 6), umbrales_vigilados=[UMBRAL])
    montos = [o.monto for o in resultado.operaciones_senaladas]
    assert montos == [Decimal(9_500)] * 6 + [Decimal(80_000)] * 10
    assert _senales(resultado.operaciones_senaladas[0]) == {"umbral", "redondeo"}


def test_dos_pruebas_sobre_las_mismas_cifras_cuentan_como_una_sola_senal():
    """«Empieza por 9» y «empieza por 94» describen lo mismo: no deben ganarle a dos señales reales."""
    montos = [*montos_benford(2000), *[Decimal("94321.17")] * 300, *[Decimal(9_500)] * 40]
    iniciales = [p for p in PruebaBenford if p is not PruebaBenford.ULTIMOS_DOS_DIGITOS]
    resultado = _analizar(_txs(montos), umbrales_vigilados=[UMBRAL], pruebas=iniciales)
    primeras = resultado.operaciones_senaladas[:40]
    assert all("umbral" in _senales(o) for o in primeras) and Decimal(9_500) in {o.monto for o in primeras}
    repetida = next(o for o in resultado.operaciones_senaladas if o.monto == Decimal("94321.17"))
    assert {"primer_digito", "primeros_dos_digitos"} <= _senales(repetida)


def test_solo_se_senalan_los_digitos_que_sobran():
    resultado = _analizar(_txs(montos_inventados(1200)), pruebas=[PruebaBenford.PRIMER_DIGITO])
    prueba = resultado.pruebas[0]
    sobran = {f.digito for f in prueba.frecuencias if f.atipico and f.proporcion > f.esperada}
    faltan = {f.digito for f in prueba.frecuencias if f.atipico and f.proporcion < f.esperada}
    senalados = {
        m.digito for o in resultado.operaciones_senaladas for m in o.motivos if m.senal == "primer_digito"
    }
    assert faltan and senalados and senalados <= sobran


def test_se_limita_la_lista_pero_se_dice_cuantas_son():
    resultado = _analizar(_txs([Decimal(500)] * 250))
    assert len(resultado.operaciones_senaladas) == MAX_OPERACIONES_SENALADAS == 100
    assert resultado.total_senaladas == 250


def test_con_pocas_operaciones_los_digitos_no_senalan_a_nadie():
    resultado = _analizar(_txs([Decimal("912.34")] * 50))
    assert resultado.operaciones_senaladas == []


def test_los_canales_donde_lo_redondo_es_normal_no_se_senalan():
    txs = _txs([Decimal(500)] * 10, canal=Canal.TRANSFERENCIA) + _txs(
        [Decimal(700)] * 10, canal=Canal.EFECTIVO
    )
    resultado = _analizar(txs)
    assert {o.canal for o in resultado.operaciones_senaladas} == {Canal.TRANSFERENCIA}


def test_si_hubo_conversion_se_da_tambien_el_monto_convertido():
    """Los dígitos se miran sobre el convertido: sin él, «empieza por 9» no cuadraría con US$ 26."""
    dolares = _txs([Decimal(200)] * 6, moneda="USD", tasa_bcv=Decimal("36.5"))
    primera = _analizar(dolares + _txs([Decimal(500)] * 6)).operaciones_senaladas
    assert {(o.monto, o.monto_convertido) for o in primera} == {
        (Decimal(200), Decimal(7300)),
        (Decimal(500), None),
    }


def test_agrupar_no_cambia_las_operaciones_senaladas():
    txs = _txs([Decimal(500)] * 40, cuenta="A")
    agrupado = _analizar(txs, agrupar_por=CriterioAgrupacion.CUENTA)
    assert agrupado.operaciones_senaladas == _analizar(txs).operaciones_senaladas


# ---------------------------------------------------------------- avisos en lenguaje sencillo


def test_los_avisos_no_usan_jerga():
    txs = _txs([Decimal(1000 + i) for i in range(50)], cuenta="A")
    dolares = UmbralVigilado(nombre="Reporte", monto=Decimal(10_000), moneda="USD")
    resultado = _analizar(txs, umbrales_vigilados=[dolares], agrupar_por=CriterioAgrupacion.CUENTA)
    avisos = " ".join(resultado.advertencias)
    for tecnico in ("magnitud", "Benford", "grupo(s)", "orientativas"):
        assert tecnico not in avisos
    assert "Solo hay 50 operaciones válidas y se necesitan al menos 300" in avisos
    assert "'Reporte'" in avisos and "tasa BCV" in avisos  # el front busca el nombre entre comillas
    assert "1 cuenta no se evaluó por separado" in avisos


def test_el_aviso_de_rango_estrecho_da_la_proporcion_real():
    avisos = _analizar(_txs([Decimal(1000), Decimal(4500)])).advertencias
    assert any("el mayor es 4,5 veces el menor" in a for a in avisos)
    iguales = _analizar(_txs([Decimal(1000)] * 2)).advertencias
    assert any("Todos los montos son iguales" in a for a in iguales)
    amplios = _analizar(_txs([Decimal(1000), Decimal(500_000)])).advertencias
    assert not any("tamaño" in a for a in amplios)


# ---------------------------------------------------------------- de punta a punta

CSV = "id;monto;fecha;cuenta\n" + "\n".join(
    ["R0;esto no es un monto;01/02/2026;0102-SECRETA"]
    + [f"R{i};{500 * i},00;01/02/2026;0102-SECRETA" for i in range(1, 11)]
)


def _subir(cliente, csrf, **campos):
    formato = json.dumps({"omitir_filas_invalidas": True})
    r = cliente.post(
        "/analisis/csv", files={"archivo": ("x.csv", CSV)}, data={"formato": formato, **campos}, headers=csrf
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_se_guardan_cifradas_y_siguen_al_reabrir(cliente, admin, bd_limpia: Engine):
    creado = _subir(cliente, admin)
    reabierto = cliente.get(f"/analisis/{creado['id']}").json()["resultado"]
    assert reabierto["total_senaladas"] == 10
    primera = reabierto["operaciones_senaladas"][0]
    # La fila es la del archivo (cabecera = 1), contando la inválida que se omitió.
    assert (primera["id"], primera["fila"], primera["cuenta"]) == ("R10", 12, "0102-SECRETA")
    assert any("1 fila" in a for a in reabierto["advertencias"])

    with bd_limpia.connect() as conexion:
        fila = conexion.execute(text("SELECT analisis::text, resultado FROM analisis")).one()
    assert "SECRETA" not in fila[0] and b"SECRETA" not in bytes(fila[1])


def test_sin_guardar_se_muestran_pero_no_quedan_en_la_base(cliente, admin, bd_limpia: Engine):
    resultado = _subir(cliente, admin, guardar="false")["resultado"]
    assert len(resultado["operaciones_senaladas"]) == 10
    with bd_limpia.connect() as conexion:
        assert conexion.execute(text("SELECT count(*) FROM analisis")).scalar_one() == 0


def test_un_analisis_anterior_se_distingue_de_uno_sin_operaciones():
    anterior = _analizar(_txs([Decimal(500)] * 10)).model_dump(mode="json")
    del anterior["operaciones_senaladas"], anterior["total_senaladas"]
    assert ResultadoAnalisis.model_validate(anterior).operaciones_senaladas is None
