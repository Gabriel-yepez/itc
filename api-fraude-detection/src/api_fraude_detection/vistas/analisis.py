from collections import Counter
from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, Field

from ..modelos.dominio.entidades import MetricasAnalisis, RegistroAnalisis, UnidadTiempo
from ..modelos.dominio.parametros import NivelRiesgo
from ..modelos.dominio.resultados import ResultadoAnalisis
from ..modelos.servicios.analisis import NIVELES_POR_REVISAR


class RespuestaAnalisis(BaseModel):
    id: int | None
    perfil_id: int | None
    descripcion: str
    creado_en: datetime
    parametros: dict[str, Any]
    resultado: ResultadoAnalisis


class ResumenAnalisis(BaseModel):
    id: int
    usuario_id: int
    perfil_id: int | None
    descripcion: str
    puntaje: float
    nivel_riesgo: NivelRiesgo
    total_transacciones: int
    datos_suficientes: bool = Field(description="False: hubo muy pocas operaciones para evaluar el riesgo")
    creado_en: datetime


class ConteoNiveles(BaseModel):
    bajo: int = 0
    medio: int = 0
    alto: int = 0
    critico: int = 0
    sin_datos: int = 0


class PuntoSerie(BaseModel):
    inicio: date
    total: int
    por_revisar: int


class RespuestaMetricas(BaseModel):
    total: int
    operaciones: int
    por_revisar: int = Field(description="Análisis con riesgo alto o crítico")
    niveles: ConteoNiveles
    unidad: UnidadTiempo
    serie: list[PuntoSerie]
    recientes_por_revisar: list[ResumenAnalisis]


class VistaAnalisis:
    def detalle(self, registro: RegistroAnalisis) -> RespuestaAnalisis:
        return RespuestaAnalisis(
            id=registro.id,
            perfil_id=registro.perfil_id,
            descripcion=registro.descripcion,
            creado_en=registro.creado_en,
            parametros=registro.parametros,
            resultado=ResultadoAnalisis.model_validate(registro.resultado),
        )

    def resumen(self, registro: RegistroAnalisis) -> ResumenAnalisis:
        return ResumenAnalisis(
            id=registro.id,
            usuario_id=registro.usuario_id,
            perfil_id=registro.perfil_id,
            descripcion=registro.descripcion,
            puntaje=registro.puntaje,
            nivel_riesgo=registro.nivel_riesgo,
            total_transacciones=registro.total_transacciones,
            datos_suficientes=registro.datos_suficientes,
            creado_en=registro.creado_en,
        )

    def lista(self, registros: list[RegistroAnalisis]) -> list[ResumenAnalisis]:
        return [self.resumen(r) for r in registros]

    def metricas(self, metricas: MetricasAnalisis) -> RespuestaMetricas:
        niveles: Counter[str] = Counter()
        total: Counter[date] = Counter()
        por_revisar: Counter[date] = Counter()
        for c in metricas.conteos:
            niveles[c.nivel.value if c.nivel else "sin_datos"] += c.total
            total[c.inicio] += c.total
            if c.nivel in NIVELES_POR_REVISAR:
                por_revisar[c.inicio] += c.total
        return RespuestaMetricas(
            total=total.total(),
            operaciones=sum(c.operaciones for c in metricas.conteos),
            por_revisar=por_revisar.total(),
            niveles=ConteoNiveles(**niveles),
            unidad=metricas.unidad,
            serie=[PuntoSerie(inicio=t, total=total[t], por_revisar=por_revisar[t]) for t in metricas.tramos],
            recientes_por_revisar=self.lista(metricas.recientes_por_revisar),
        )
