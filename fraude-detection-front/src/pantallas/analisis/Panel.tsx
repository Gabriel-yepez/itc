import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'

import { api, normalizarError, type ErrorApi, type Metricas, type PeriodoMetricas, type UsuarioPublico } from '../../api'
import { Aviso } from '../../componentes/Aviso'
import { Opciones } from '../../componentes/Campos'
import { GraficoActividad } from '../../componentes/GraficoActividad'
import { RUTAS } from '../../rutas'
import { FONDO_NIVEL } from '../../utilidades/clasesNivel'
import { NIVEL } from '../../utilidades/etiquetas'
import { entero } from '../../utilidades/formato'
import { FilaAnalisis } from './FilaAnalisis'

const PERIODOS: readonly { valor: PeriodoMetricas; texto: string }[] = [
  { valor: '30d', texto: '30 días' },
  { valor: '90d', texto: '90 días' },
  { valor: '12m', texto: '12 meses' },
]

const TITULO_ACTIVIDAD: Record<Metricas['unidad'], string> = {
  dia: 'Análisis por día',
  semana: 'Análisis por semana',
  mes: 'Análisis por mes',
}

const NIVELES = ['critico', 'alto', 'medio', 'bajo'] as const

/** Página de `/dashboard`: qué se ha analizado y qué hay que mirar primero. */
export function Panel({ usuario }: { usuario: UsuarioPublico }) {
  const [periodo, setPeriodo] = useState<PeriodoMetricas>('30d')
  const [cargadas, setCargadas] = useState<{ periodo: PeriodoMetricas; metricas: Metricas } | null>(null)
  const [error, setError] = useState<ErrorApi | null>(null)
  const metricas = cargadas?.metricas

  useEffect(() => {
    const control = new AbortController()
    api.analisis
      .metricas(periodo, control.signal)
      .then((nuevas) => {
        setCargadas({ periodo, metricas: nuevas })
        setError(null)
      })
      .catch((e: unknown) => {
        const causa = normalizarError(e)
        if (causa.tipo !== 'cancelada') setError(causa)
      })
    return () => control.abort()
  }, [periodo])

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="titulo text-3xl sm:text-4xl">Panel</h1>
        <Opciones leyenda="Periodo que se resume" valor={periodo} onCambio={setPeriodo} opciones={PERIODOS} />
      </div>
      <p className="mt-2 text-tinta-media">
        {usuario.rol === 'admin' ? 'Los análisis guardados de todos los usuarios.' : 'Los análisis que usted ha guardado.'}
      </p>

      {error && (
        <div className="mt-6">
          <Aviso titulo="No se pudieron cargar las métricas">{error.message}</Aviso>
        </div>
      )}

      {!metricas ? (
        !error && (
          <div className="mt-6 grid gap-5" aria-busy="true" aria-label="Cargando las métricas">
            <div className="hoja h-32 animate-pulse bg-papel-hondo/60" />
            <div className="hoja h-80 animate-pulse bg-papel-hondo/60" />
          </div>
        )
      ) : metricas.total === 0 ? (
        <div className="hoja mt-6 px-6 py-12 text-center">
          <h2 className="titulo text-xl">No hay análisis en este periodo</h2>
          <p className="mx-auto mt-2 max-w-md text-tinta-media">
            Elija un periodo más largo o suba un extracto: aquí verá cuántos revisó y cuáles necesitan atención.
          </p>
          <Link to={RUTAS.nuevo} className="boton-primario mt-6">
            Hacer un análisis
          </Link>
        </div>
      ) : (
        // Al cambiar de periodo se mantiene lo anterior, atenuado, hasta que llegue lo nuevo.
        <div className={`transition-opacity ${cargadas?.periodo !== periodo && !error ? 'opacity-50' : ''}`}>
          <Contenido metricas={metricas} />
        </div>
      )}
    </section>
  )
}

function Contenido({ metricas: m }: { metricas: Metricas }) {
  const mayor = Math.max(...Object.values(m.niveles))
  return (
    <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
      <dl className="hoja grid grid-cols-2 gap-px overflow-hidden bg-linea lg:col-span-3 lg:grid-cols-4">
        <Cifra nombre="Por revisar" valor={m.por_revisar} nota="con riesgo alto o crítico" />
        <Cifra nombre="Análisis hechos" valor={m.total} nota="en el periodo" />
        <Cifra nombre="Operaciones revisadas" valor={m.operaciones} nota="sumando todos los archivos" />
        <Cifra nombre="Faltan datos" valor={m.niveles.sin_datos} nota="tenían muy pocas operaciones" />
      </dl>

      <Tarjeta titulo={TITULO_ACTIVIDAD[m.unidad]} className="lg:col-span-2">
        <GraficoActividad serie={m.serie} unidad={m.unidad} />
      </Tarjeta>

      <Tarjeta titulo="Resultados por riesgo">
        <ul className="grid gap-4">
          {NIVELES.map((nivel) => (
            <Barra key={nivel} nombre={NIVEL[nivel]} valor={m.niveles[nivel]} mayor={mayor} color={FONDO_NIVEL[nivel]} />
          ))}
          <Barra nombre="Faltan datos" valor={m.niveles.sin_datos} mayor={mayor} color="bg-linea-fuerte" />
        </ul>
      </Tarjeta>

      <div className="lg:col-span-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
          <h2 className="titulo text-xl">Lo último por revisar</h2>
          <Link to={RUTAS.analisis} className="enlace inline-flex min-h-11 items-center text-sm">
            Ver todo el historial
          </Link>
        </div>
        {m.recientes_por_revisar.length > 0 ? (
          <ul className="hoja mt-2 divide-y divide-linea overflow-hidden">
            {m.recientes_por_revisar.map((a) => (
              <FilaAnalisis key={a.id} analisis={a} />
            ))}
          </ul>
        ) : (
          <p className="hoja mt-2 px-5 py-6 text-tinta-media sm:px-6">
            Ningún análisis del periodo salió con riesgo alto o crítico.
          </p>
        )}
      </div>
    </div>
  )
}

function Cifra({ nombre, valor, nota }: { nombre: string; valor: number; nota: string }) {
  return (
    <div className="flex min-w-0 flex-col bg-hoja p-4 sm:p-6">
      <dt className="text-sm font-medium text-tinta-media">{nombre}</dt>
      <dd className="mt-1">
        <span className="titulo block text-2xl leading-tight sm:text-4xl">{entero(valor)}</span>
        <span className="mt-1 block text-sm text-tinta-suave">{nota}</span>
      </dd>
    </div>
  )
}

function Tarjeta({ titulo, className = '', children }: { titulo: string; className?: string; children: ReactNode }) {
  return (
    <div className={`hoja min-w-0 p-4 sm:p-6 ${className}`}>
      <h2 className="titulo mb-4 text-xl">{titulo}</h2>
      {children}
    </div>
  )
}

function Barra({ nombre, valor, mayor, color }: { nombre: string; valor: number; mayor: number; color: string }) {
  return (
    <li>
      <span className="flex justify-between gap-3 text-[0.95rem]">
        <span className="text-tinta-media">{nombre}</span>
        <span className="cifra font-semibold">{entero(valor)}</span>
      </span>
      <span className="mt-1.5 block h-2.5 rounded-r-sm bg-papel">
        <span
          style={{ '--ancho': `${mayor ? (valor / mayor) * 100 : 0}%` } as CSSProperties}
          className={`block h-full w-(--ancho) rounded-r-sm ${color}`}
        />
      </span>
    </li>
  )
}
