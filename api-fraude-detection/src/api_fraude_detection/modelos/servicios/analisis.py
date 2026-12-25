from collections.abc import Callable, Sequence
from datetime import date, datetime, time, timedelta, timezone

from ...core.errores import DatosInsuficientes, NoEncontrado
from ..dominio.detector import DetectorFraude
from ..dominio.entidades import MetricasAnalisis, Periodo, RegistroAnalisis, UnidadTiempo, ahora
from ..dominio.parametros import NivelRiesgo
from ..dominio.transacciones import Transaccion
from ..repositorios.interfaces import RepositorioAnalisis
from .auditoria import ServicioAuditoria
from .autenticacion import UsuarioAutenticado
from .perfiles import ServicioPerfiles

# Venezuela no tiene horario de verano: basta el desfase fijo.
HORA_VENEZUELA = timezone(timedelta(hours=-4))
NIVELES_POR_REVISAR = frozenset({NivelRiesgo.ALTO, NivelRiesgo.CRITICO})
_MAX_RECIENTES = 5


def _tramos(periodo: Periodo, hoy: date) -> tuple[UnidadTiempo, list[date]]:
    """Inicio de cada tramo del periodo, del más antiguo al actual."""
    if periodo is Periodo.DIAS_30:
        return UnidadTiempo.DIA, [hoy - timedelta(days=n) for n in reversed(range(30))]
    if periodo is Periodo.DIAS_90:
        lunes = hoy - timedelta(days=hoy.weekday())
        return UnidadTiempo.SEMANA, [lunes - timedelta(weeks=n) for n in reversed(range(13))]
    meses = hoy.year * 12 + hoy.month - 1
    return UnidadTiempo.MES, [date((meses - n) // 12, (meses - n) % 12 + 1, 1) for n in reversed(range(12))]


class ServicioAnalisis:
    def __init__(
        self,
        detector: DetectorFraude,
        perfiles: ServicioPerfiles,
        analisis: RepositorioAnalisis,
        max_transacciones: int,
        auditoria: ServicioAuditoria | None = None,
        reloj: Callable[[], datetime] = ahora,
    ):
        self._detector = detector
        self._perfiles = perfiles
        self._analisis = analisis
        self._max_transacciones = max_transacciones
        self._auditoria = auditoria
        self._reloj = reloj

    def analizar(
        self,
        transacciones: Sequence[Transaccion],
        actual: UsuarioAutenticado,
        perfil_id: int | None = None,
        sobrescrituras: dict | None = None,
        descripcion: str = "",
        guardar: bool = True,
        advertencias_extra: list[str] | None = None,
    ) -> RegistroAnalisis:
        if not transacciones:
            raise DatosInsuficientes("No se recibieron transacciones")
        if len(transacciones) > self._max_transacciones:
            raise DatosInsuficientes(
                f"Se admiten como máximo {self._max_transacciones} transacciones por análisis"
            )

        perfil, parametros = self._perfiles.resolver_parametros(perfil_id, sobrescrituras)
        resultado = self._detector.analizar(transacciones, parametros)
        resultado.advertencias.extend(advertencias_extra or [])

        # Se guardan parámetros y resultado (auditable), no el archivo: de las operaciones solo
        # quedan las señaladas, con un máximo, y cifradas dentro del resultado.
        registro = RegistroAnalisis(
            usuario_id=actual.usuario.id,
            perfil_id=perfil.id if perfil else None,
            descripcion=descripcion,
            parametros=parametros.model_dump(mode="json"),
            resultado=resultado.model_dump(mode="json"),
            puntaje=resultado.puntaje,
            nivel_riesgo=resultado.nivel_riesgo,
            total_transacciones=len(transacciones),
            creado_en=self._reloj(),
        )
        if guardar:
            self._analisis.guardar(registro)
        if self._auditoria is not None:
            # Quién analizó qué volumen y con qué resultado (sin montos ni cuentas).
            self._auditoria.registrar(
                "analisis_ejecutado",
                analisis_id=registro.id,
                transacciones=registro.total_transacciones,
                nivel_riesgo=registro.nivel_riesgo.value,
                perfil_id=registro.perfil_id,
            )
        return registro

    def obtener(self, analisis_id: int, actual: UsuarioAutenticado) -> RegistroAnalisis:
        registro = self._analisis.obtener_por_id(analisis_id)
        # El análisis de otro usuario responde igual que uno inexistente: un 403 confirmaría que
        # ese número de expediente existe.
        if registro is None or (not actual.es_admin and registro.usuario_id != actual.usuario.id):
            raise NoEncontrado("Análisis no encontrado")
        return registro

    def listar(self, actual: UsuarioAutenticado, limite: int, desplazamiento: int) -> list[RegistroAnalisis]:
        usuario_id = None if actual.es_admin else actual.usuario.id
        return self._analisis.listar(usuario_id, limite, desplazamiento)

    def metricas(self, actual: UsuarioAutenticado, periodo: Periodo) -> MetricasAnalisis:
        usuario_id = None if actual.es_admin else actual.usuario.id
        unidad, tramos = _tramos(periodo, self._reloj().astimezone(HORA_VENEZUELA).date())
        desde = datetime.combine(tramos[0], time.min, HORA_VENEZUELA)
        return MetricasAnalisis(
            unidad=unidad,
            tramos=tramos,
            conteos=self._analisis.contar_por_tramo(unidad, desde, usuario_id),
            recientes_por_revisar=self._analisis.listar(
                usuario_id, limite=_MAX_RECIENTES, niveles=NIVELES_POR_REVISAR, desde=desde
            ),
        )
