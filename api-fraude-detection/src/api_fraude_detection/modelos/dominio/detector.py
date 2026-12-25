"""Motor de detección de fraude: normaliza las operaciones al contexto venezolano
(reconversiones, bolívares/dólares a tasa BCV), aplica las pruebas de Benford y
complementa con señales de fraccionamiento bajo umbrales y de montos redondos.
"""

import heapq
import math
from collections import Counter, defaultdict
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Protocol

from .benford.distribuciones import extraer_digito
from .benford.pruebas import ejecutar_prueba
from .parametros import (
    RECONVERSIONES_VES,
    Canal,
    Conformidad,
    CriterioAgrupacion,
    Moneda,
    NivelRiesgo,
    ParametrosDeteccion,
    PruebaBenford,
    UmbralVigilado,
)
from .resultados import (
    MotivoSenalamiento,
    OperacionSenalada,
    ResultadoAnalisis,
    ResultadoGrupo,
    ResultadoPrueba,
    ResultadoRedondeo,
    ResultadoUmbral,
)
from .transacciones import Transaccion

NOMBRES_PRUEBAS = {
    PruebaBenford.PRIMER_DIGITO: "primer dígito",
    PruebaBenford.SEGUNDO_DIGITO: "segundo dígito",
    PruebaBenford.PRIMEROS_DOS_DIGITOS: "primeros dos dígitos",
    PruebaBenford.ULTIMOS_DOS_DIGITOS: "últimos dos dígitos",
}

MAX_OPERACIONES_SENALADAS = 100

# Pruebas que miran las mismas cifras describen un solo hecho («empieza por 9» y «empieza por 94»,
# «termina en 00» y «es redondo»): al ordenar las operaciones cuentan como una señal, no como dos.
_FAMILIA_PRUEBA = {
    PruebaBenford.PRIMER_DIGITO: "inicio",
    PruebaBenford.SEGUNDO_DIGITO: "inicio",
    PruebaBenford.PRIMEROS_DOS_DIGITOS: "inicio",
    PruebaBenford.ULTIMOS_DOS_DIGITOS: "final",
}
_FAMILIA_REDONDEO = "final"
_FAMILIA_UMBRAL = "umbral"


class DetectorFraude(Protocol):
    def analizar(
        self, transacciones: Sequence[Transaccion], parametros: ParametrosDeteccion
    ) -> ResultadoAnalisis: ...


@dataclass(frozen=True, slots=True)
class _Operacion:
    monto_nominal: Decimal  # tal como se registró (para la prueba de redondeo)
    monto_moneda: Decimal  # reconvertido a la unidad monetaria actual, en su moneda
    monto_base: Decimal  # convertido a la moneda base del análisis
    moneda: Moneda
    tasa: Decimal | None  # Bs (actuales) por USD
    canal: Canal
    cuenta: str | None
    origen: Transaccion  # tal como llegó, para poder mostrarla si se señala
    posicion: int  # en la lista recibida, desde 1


def numero_ve(valor: float | Decimal, decimales: int = 0) -> str:
    """Formato venezolano para los textos de hallazgos: 1234567.891 -> "1.234.567,89"."""
    texto = f"{valor:,.{decimales}f}"
    return texto.replace(",", "\x00").replace(".", ",").replace("\x00", ".")


def porcentaje_ve(proporcion: float, decimales: int = 1) -> str:
    return f"{numero_ve(proporcion * 100, decimales)} %"


def cantidad_ve(n: int, singular: str, plural: str) -> str:
    return f"{numero_ve(n)} {singular if n == 1 else plural}"


def factor_reconversion(fecha: date | None) -> Decimal:
    """Divisor que lleva bolívares de `fecha` a bolívares digitales (sin fecha se asume actual)."""
    if fecha is None:
        return Decimal(1)
    for hasta, factor in RECONVERSIONES_VES:
        if fecha < hasta:
            return factor
    return Decimal(1)


def convertir(monto: Decimal, de: Moneda, a: Moneda, tasa: Decimal | None) -> Decimal | None:
    if de is a:
        return monto
    if tasa is None:
        return None
    return monto / tasa if de is Moneda.VES else monto * tasa


def clasificar_riesgo(puntaje: float, parametros: ParametrosDeteccion) -> NivelRiesgo:
    cortes = parametros.cortes_nivel_riesgo
    if puntaje >= cortes.critico:
        return NivelRiesgo.CRITICO
    if puntaje >= cortes.alto:
        return NivelRiesgo.ALTO
    if puntaje >= cortes.medio:
        return NivelRiesgo.MEDIO
    return NivelRiesgo.BAJO


class DetectorBenford:
    def analizar(
        self, transacciones: Sequence[Transaccion], parametros: ParametrosDeteccion
    ) -> ResultadoAnalisis:
        excluidas: Counter[str] = Counter()
        poblacion = [
            op
            for posicion, tx in enumerate(transacciones, start=1)
            if (op := self._normalizar(tx, posicion, parametros, excluidas)) is not None
        ]
        resultado = self._analizar_poblacion(poblacion, parametros, excluidas, len(transacciones))
        if parametros.agrupar_por is not None:
            self._analizar_grupos(poblacion, parametros, resultado)
        self._senalar_operaciones(poblacion, parametros, resultado)
        return resultado

    # ------------------------------------------------------------------ normalización

    def _normalizar(
        self, tx: Transaccion, posicion: int, parametros: ParametrosDeteccion, excluidas: Counter[str]
    ) -> _Operacion | None:
        if parametros.canales and tx.canal not in parametros.canales:
            excluidas["canal_no_seleccionado"] += 1
            return None
        if parametros.tipos_operacion and tx.tipo not in parametros.tipos_operacion:
            excluidas["tipo_no_seleccionado"] += 1
            return None

        # Los montos en bolívares (y las tasas Bs/USD) de fechas anteriores a una
        # reconversión se llevan a bolívares digitales.
        factor = factor_reconversion(tx.fecha) if parametros.aplicar_reconversion else Decimal(1)
        monto_moneda = tx.monto / factor if tx.moneda is Moneda.VES else tx.monto
        tasa = tx.tasa_bcv / factor if tx.tasa_bcv else parametros.tasa_bcv_predeterminada

        monto_base = convertir(monto_moneda, tx.moneda, parametros.moneda_base, tasa)
        if monto_base is None:
            excluidas["sin_tasa_de_cambio"] += 1
            return None
        return _Operacion(
            monto_nominal=tx.monto,
            monto_moneda=monto_moneda,
            monto_base=monto_base,
            moneda=tx.moneda,
            tasa=tasa,
            canal=tx.canal,
            cuenta=tx.cuenta,
            origen=tx,
            posicion=posicion,
        )

    # ------------------------------------------------------------------ análisis

    def _analizar_poblacion(
        self,
        poblacion: list[_Operacion],
        parametros: ParametrosDeteccion,
        excluidas: Counter[str],
        total_recibidas: int,
    ) -> ResultadoAnalisis:
        excluidas = Counter(excluidas)
        muestra: list[_Operacion] = []
        for op in poblacion:
            if op.monto_base < parametros.monto_minimo:
                excluidas["bajo_monto_minimo"] += 1
            elif parametros.monto_maximo is not None and op.monto_base > parametros.monto_maximo:
                excluidas["sobre_monto_maximo"] += 1
            else:
                muestra.append(op)

        montos = [op.monto_base for op in muestra]
        advertencias: list[str] = []
        if len(muestra) < parametros.tamano_muestra_minimo:
            advertencias.append(
                f"Solo hay {cantidad_ve(len(muestra), 'operación válida', 'operaciones válidas')} y se "
                f"necesitan al menos {numero_ve(parametros.tamano_muestra_minimo)}. Con tan pocas, los "
                "dígitos pueden parecer raros por casualidad: se muestran como referencia y no suman "
                "al puntaje."
            )

        minimo = min(montos, default=None)
        maximo = max(montos, default=None)
        ordenes = math.log10(maximo / minimo) if minimo and maximo else None
        if ordenes is not None and ordenes < 2:
            advertencias.append(self._aviso_montos_parecidos(maximo / minimo))

        pruebas = [ejecutar_prueba(prueba, montos, parametros) for prueba in parametros.pruebas]
        umbrales = [
            self._evaluar_umbral(umbral, poblacion, parametros, advertencias)
            for umbral in parametros.umbrales_vigilados
        ]
        redondeo = self._evaluar_redondeo(poblacion, parametros)

        # Las pruebas de dígitos miden el mismo fenómeno: cuenta la más severa.
        puntaje = max((p.puntos for p in pruebas), default=0.0)
        puntaje += sum(u.puntos for u in umbrales)
        puntaje += redondeo.puntos if redondeo else 0.0
        puntaje = round(min(puntaje, 100.0), 2)

        return ResultadoAnalisis(
            moneda_base=parametros.moneda_base,
            total_recibidas=total_recibidas,
            total_analizadas=len(muestra),
            excluidas=dict(excluidas),
            monto_minimo_observado=minimo,
            monto_maximo_observado=maximo,
            ordenes_de_magnitud=round(ordenes, 2) if ordenes is not None else None,
            pruebas=pruebas,
            umbrales=umbrales,
            redondeo=redondeo,
            grupos=[],
            grupos_omitidos_por_tamano=0,
            puntaje=puntaje,
            nivel_riesgo=clasificar_riesgo(puntaje, parametros),
            hallazgos=self._redactar_hallazgos(pruebas, umbrales, redondeo),
            advertencias=advertencias,
        )

    def _evaluar_umbral(
        self,
        umbral: UmbralVigilado,
        poblacion: list[_Operacion],
        parametros: ParametrosDeteccion,
        advertencias: list[str],
    ) -> ResultadoUmbral:
        tolerancia = Decimal(str(umbral.tolerancia_pct)) / 100
        desde = umbral.monto * (1 - tolerancia)
        hasta = umbral.monto * (1 + tolerancia)
        debajo = encima = sin_tasa = 0
        for op in poblacion:
            monto = convertir(op.monto_moneda, op.moneda, umbral.moneda, op.tasa)
            if monto is None:
                sin_tasa += 1
            elif desde <= monto < umbral.monto:
                debajo += 1
            elif umbral.monto <= monto < hasta:
                encima += 1
        if sin_tasa:
            advertencias.append(
                f"{cantidad_ve(sin_tasa, 'operación no se comparó', 'operaciones no se compararon')} con "
                f"'{umbral.nombre}' porque falta la tasa BCV (bolívares por dólar) de ese día."
            )

        # Con densidad Benford (∝ 1/x) la banda inferior contiene naturalmente algo más
        # de operaciones que la superior: ln(1/(1-t)) / ln(1+t).
        t = umbral.tolerancia_pct / 100
        razon_esperada = math.log(1 / (1 - t)) / math.log(1 + t)
        razon = debajo / encima if encima else None
        alerta = debajo >= parametros.minimo_transacciones_banda and (
            razon is None or razon > parametros.factor_concentracion_umbral * razon_esperada
        )
        return ResultadoUmbral(
            nombre=umbral.nombre,
            monto=umbral.monto,
            moneda=umbral.moneda,
            banda_inferior_desde=desde,
            banda_superior_hasta=hasta,
            en_banda_inferior=debajo,
            en_banda_superior=encima,
            razon_observada=round(razon, 4) if razon is not None else None,
            razon_esperada=round(razon_esperada, 4),
            alerta=alerta,
            puntos=parametros.ponderaciones.concentracion_bajo_umbral if alerta else 0.0,
        )

    def _evaluar_redondeo(
        self, poblacion: list[_Operacion], parametros: ParametrosDeteccion
    ) -> ResultadoRedondeo | None:
        multiplo = parametros.multiplo_redondo
        candidatos = [
            op
            for op in poblacion
            if op.canal not in parametros.canales_excluidos_redondeo and op.monto_nominal >= multiplo
        ]
        if not candidatos:
            return None
        redondos = sum(1 for op in candidatos if self._es_redonda(op, parametros))
        proporcion = redondos / len(candidatos)
        esperada = 1 / multiplo
        alerta = (
            redondos >= parametros.minimo_transacciones_banda
            and proporcion > parametros.factor_exceso_redondos * esperada
        )
        return ResultadoRedondeo(
            multiplo=multiplo,
            evaluados=len(candidatos),
            redondos=redondos,
            proporcion=round(proporcion, 6),
            esperada=esperada,
            alerta=alerta,
            puntos=parametros.ponderaciones.exceso_montos_redondos if alerta else 0.0,
        )

    def _analizar_grupos(
        self, poblacion: list[_Operacion], parametros: ParametrosDeteccion, resultado: ResultadoAnalisis
    ) -> None:
        grupos: dict[str, list[_Operacion]] = defaultdict(list)
        for op in poblacion:
            if parametros.agrupar_por is CriterioAgrupacion.CUENTA:
                clave = op.cuenta or "(sin cuenta)"
            else:
                clave = op.canal.value
            grupos[clave].append(op)

        parametros_grupo = parametros.model_copy(update={"agrupar_por": None})
        evaluados: list[ResultadoGrupo] = []
        for clave, operaciones in grupos.items():
            parcial = self._analizar_poblacion(operaciones, parametros_grupo, Counter(), len(operaciones))
            if parcial.total_analizadas < parametros.tamano_muestra_minimo:
                resultado.grupos_omitidos_por_tamano += 1
                continue
            primer_digito = next(
                (p for p in parcial.pruebas if p.prueba is PruebaBenford.PRIMER_DIGITO), None
            )
            evaluados.append(
                ResultadoGrupo(
                    clave=clave,
                    total_analizadas=parcial.total_analizadas,
                    puntaje=parcial.puntaje,
                    nivel_riesgo=parcial.nivel_riesgo,
                    conformidad_primer_digito=primer_digito.conformidad if primer_digito else None,
                    hallazgos=parcial.hallazgos,
                )
            )

        evaluados.sort(key=lambda g: g.puntaje, reverse=True)
        resultado.grupos = evaluados[: parametros.max_grupos_reportados]
        riesgosos = [g for g in evaluados if g.nivel_riesgo in (NivelRiesgo.ALTO, NivelRiesgo.CRITICO)]
        if riesgosos:
            criterio = parametros.agrupar_por.value
            resultado.hallazgos.append(
                f"{len(riesgosos)} grupo(s) por {criterio} con riesgo alto o crítico: "
                + ", ".join(g.clave for g in riesgosos[:10])
                + ("…" if len(riesgosos) > 10 else "")
            )
        if resultado.grupos_omitidos_por_tamano:
            grupo, grupos_ = (
                ("cuenta", "cuentas")
                if parametros.agrupar_por is CriterioAgrupacion.CUENTA
                else ("canal", "canales")
            )
            omitidos = cantidad_ve(
                resultado.grupos_omitidos_por_tamano,
                f"{grupo} no se evaluó por separado porque tiene",
                f"{grupos_} no se evaluaron por separado porque tienen",
            )
            resultado.advertencias.append(
                f"{omitidos} menos de {numero_ve(parametros.tamano_muestra_minimo)} operaciones."
            )

    # ------------------------------------------------------------------ operaciones señaladas

    def _senalar_operaciones(
        self, poblacion: list[_Operacion], parametros: ParametrosDeteccion, resultado: ResultadoAnalisis
    ) -> None:
        """Las operaciones que coinciden con las señales del conjunto, empezando por las que reúnen
        más señales distintas; a igualdad, donde el exceso es mayor y luego la de mayor monto."""
        total = 0

        def ordenables() -> Iterator[tuple]:
            nonlocal total
            for op, motivos, pesos in self._coincidencias(poblacion, parametros, resultado):
                total += 1
                # La posición es única: el orden es estable y nunca se comparan los objetos.
                yield len(pesos), round(sum(pesos.values()), 6), op.monto_base, -op.posicion, op, motivos

        primeras = heapq.nlargest(MAX_OPERACIONES_SENALADAS, ordenables())
        resultado.operaciones_senaladas = [
            OperacionSenalada(
                fila=op.origen.fila or op.posicion,
                id=op.origen.id,
                fecha=op.origen.fecha,
                monto=op.origen.monto,
                moneda=op.moneda,
                monto_convertido=op.monto_base if op.monto_base != op.origen.monto else None,
                canal=op.canal,
                tipo=op.origen.tipo,
                cuenta=op.cuenta,
                motivos=motivos,
            )
            for *_, op, motivos in primeras
        ]
        resultado.total_senaladas = total

    def _coincidencias(
        self, poblacion: list[_Operacion], parametros: ParametrosDeteccion, resultado: ResultadoAnalisis
    ) -> Iterator[tuple[_Operacion, list[MotivoSenalamiento], dict[str, float]]]:
        """Cada operación con sus motivos y el peso de cada familia de señales: la parte (0 a 1) de
        las operaciones iguales a ella que sobra respecto a lo natural."""
        # Solo los dígitos que sobran: que falten montos con un dígito no señala a ninguno.
        digitos = {
            p.prueba: {
                f.digito: 1 - f.esperada / f.proporcion
                for f in p.frecuencias
                if f.atipico and f.proporcion > f.esperada
            }
            for p in resultado.pruebas
            if p.muestra_suficiente and p.puntos > 0
        }
        umbrales = [
            (
                umbral,
                r.banda_inferior_desde,
                1 - r.razon_esperada / r.razon_observada if r.razon_observada else 1.0,
            )
            for umbral, r in zip(parametros.umbrales_vigilados, resultado.umbrales, strict=True)
            if r.alerta
        ]
        redondeo = resultado.redondeo if resultado.redondeo and resultado.redondeo.alerta else None
        if not (any(digitos.values()) or umbrales or redondeo):
            return

        for op in poblacion:
            # (familia, peso, motivo) de cada señal con la que coincide.
            halladas: list[tuple[str, float, MotivoSenalamiento]] = []
            for umbral, desde, exceso in umbrales:
                monto = convertir(op.monto_moneda, op.moneda, umbral.moneda, op.tasa)
                if monto is not None and desde <= monto < umbral.monto:
                    halladas.append(
                        (_FAMILIA_UMBRAL, exceso, MotivoSenalamiento(senal="umbral", umbral=umbral.nombre))
                    )
            if redondeo and self._es_redonda(op, parametros):
                exceso = 1 - redondeo.esperada / redondeo.proporcion
                halladas.append((_FAMILIA_REDONDEO, exceso, MotivoSenalamiento(senal="redondeo")))
            if self._en_muestra(op, parametros):
                for prueba, excesos in digitos.items():
                    digito = extraer_digito(op.monto_base, prueba) if excesos else None
                    if digito in excesos:
                        motivo = MotivoSenalamiento(senal=prueba, digito=digito)
                        halladas.append((_FAMILIA_PRUEBA[prueba], excesos[digito], motivo))
            if halladas:
                pesos: dict[str, float] = {}
                for familia, peso, _ in halladas:
                    pesos[familia] = max(peso, pesos.get(familia, 0.0))
                yield op, [motivo for *_, motivo in halladas], pesos

    @staticmethod
    def _en_muestra(op: _Operacion, parametros: ParametrosDeteccion) -> bool:
        return op.monto_base >= parametros.monto_minimo and (
            parametros.monto_maximo is None or op.monto_base <= parametros.monto_maximo
        )

    @staticmethod
    def _es_redonda(op: _Operacion, parametros: ParametrosDeteccion) -> bool:
        return (
            op.canal not in parametros.canales_excluidos_redondeo
            and op.monto_nominal >= parametros.multiplo_redondo
            and op.monto_nominal % parametros.multiplo_redondo == 0
        )

    # ------------------------------------------------------------------ redacción

    @staticmethod
    def _aviso_montos_parecidos(veces: Decimal) -> str:
        if veces == 1:
            parecido = "Todos los montos son iguales"
        elif veces < Decimal("1.1"):
            parecido = "Los montos son casi iguales"
        else:
            parecido = (
                "Los montos son de un tamaño parecido "
                f"(el mayor es {numero_ve(veces, 1 if veces < 10 else 0)} veces el menor)"
            )
        return (
            f"{parecido}. En ese caso los primeros dígitos pueden salirse de lo normal sin que haya nada "
            "raro, por ejemplo cuando las operaciones tienen un tope, como en Pago Móvil. Tome esas "
            "señales con cautela."
        )

    @staticmethod
    def _redactar_hallazgos(
        pruebas: list[ResultadoPrueba],
        umbrales: list[ResultadoUmbral],
        redondeo: ResultadoRedondeo | None,
    ) -> list[str]:
        hallazgos: list[str] = []
        for p in pruebas:
            if not p.muestra_suficiente:
                continue
            nombre = NOMBRES_PRUEBAS[p.prueba]
            if p.conformidad in (Conformidad.MARGINAL, Conformidad.NO_CONFORMIDAD):
                texto = "conformidad marginal" if p.conformidad is Conformidad.MARGINAL else "no conformidad"
                hallazgos.append(
                    f"Prueba de {nombre}: {texto} con la Ley de Benford "
                    f"(MAD = {numero_ve(p.mad, 4)}; "
                    f"esperada por azar ≈ {numero_ve(p.mad_esperada_por_azar, 4)})."
                )
            elif p.conformidad is Conformidad.NO_APLICA and p.chi_cuadrado_significativo:
                hallazgos.append(
                    f"Prueba de {nombre}: distribución distinta de la esperada "
                    f"(p = {numero_ve(p.valor_p, 4)})."
                )
            excesos = [f.digito for f in p.frecuencias if f.atipico and f.proporcion > f.esperada]
            if excesos:
                hallazgos.append(
                    f"Prueba de {nombre}: exceso significativo en "
                    + ", ".join(str(d) for d in excesos[:15])
                    + ("…" if len(excesos) > 15 else "")
                    + "."
                )
        for u in umbrales:
            if u.alerta:
                hallazgos.append(
                    f"Posible fraccionamiento bajo '{u.nombre}': "
                    f"{numero_ve(u.en_banda_inferior)} operaciones entre "
                    f"{numero_ve(u.banda_inferior_desde, 2)} y {numero_ve(u.monto, 2)} {u.moneda} frente a "
                    f"{numero_ve(u.en_banda_superior)} justo por encima "
                    f"(razón esperada ≈ {numero_ve(u.razon_esperada, 2)})."
                )
        if redondeo and redondeo.alerta:
            hallazgos.append(
                f"Exceso de montos redondos: {porcentaje_ve(redondeo.proporcion)} son múltiplos de "
                f"{numero_ve(redondeo.multiplo)} (esperado ≈ {porcentaje_ve(redondeo.esperada)})."
            )
        if not hallazgos:
            hallazgos.append("No se detectaron desviaciones relevantes respecto a la Ley de Benford.")
        return hallazgos
