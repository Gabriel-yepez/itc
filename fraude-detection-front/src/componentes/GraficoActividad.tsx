import { useRef, useState } from 'react'

import type { Metricas, PuntoSerie } from '../api'
import { entero, tramoCorto, tramoLargo } from '../utilidades/formato'
import { Desplegable } from './Desplegable'
import { useAncho } from './useAncho'

const M = { arriba: 10, derecha: 2, abajo: 28, izquierda: 34 }
const ALTO = 220
const INTERIOR_Y = ALTO - M.arriba - M.abajo
const SEPARACION = 2
const ANCHO_ROTULO = 58

/** Paso entero (1, 2, 5, 10…) con el que bastan cuatro divisiones: no hay medios análisis. */
function pasoEntero(maximo: number): number {
  for (let base = 1; ; base *= 10) {
    const paso = [1, 2, 5].map((f) => f * base).find((p) => p * 4 >= maximo)
    if (paso) return paso
  }
}

/** Barra apoyada en su base, con las esquinas de arriba redondeadas si es la última de la pila. */
function barra(x: number, base: number, ancho: number, alto: number, redonda: boolean): string {
  const r = redonda ? Math.min(4, ancho / 2, alto) : 0
  const cima = base - alto
  return `M${x} ${base}V${cima + r}q0 ${-r} ${r} ${-r}h${ancho - 2 * r}q${r} 0 ${r} ${r}V${base}Z`
}

const resumen = (p: PuntoSerie) =>
  `${entero(p.total)} análisis, ${entero(p.por_revisar)} por revisar`

/** Análisis hechos en cada tramo del periodo; en rojo, los que salieron con riesgo alto o crítico. */
export function GraficoActividad({ serie, unidad }: Pick<Metricas, 'serie' | 'unidad'>) {
  const contenedor = useRef<HTMLDivElement>(null)
  const ancho = useAncho(contenedor)
  const [activo, setActivo] = useState<number | null>(null)

  const interiorX = ancho - M.izquierda - M.derecha
  const banda = interiorX / serie.length
  const anchoBarra = Math.min(24, banda * 0.68)
  const paso = pasoEntero(Math.max(1, ...serie.map((p) => p.total)))
  const divisiones = Math.max(1, Math.ceil(Math.max(...serie.map((p) => p.total)) / paso))
  const alto = (n: number) => (INTERIOR_Y * n) / (paso * divisiones)
  const base = M.arriba + INTERIOR_Y
  const centro = (i: number) => M.izquierda + banda * (i + 0.5)
  // Se cuenta desde el final: el tramo actual siempre lleva rótulo.
  const cadaCuantos = Math.ceil(ANCHO_ROTULO / banda)
  const punto = activo === null ? undefined : serie[activo]

  return (
    <figure className="grid min-w-0 gap-3">
      <figcaption className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-tinta-media">
        <span className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-xs bg-riesgo-critico" /> Riesgo alto o crítico
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-xs bg-petroleo" /> Los demás
        </span>
      </figcaption>

      <div ref={contenedor} className="relative" onPointerLeave={() => setActivo(null)}>
        <svg
          viewBox={`0 0 ${ancho} ${ALTO}`}
          className="block h-auto w-full"
          role="img"
          aria-label="Análisis hechos en cada tramo del periodo. Los valores están en la tabla."
        >
          {Array.from({ length: divisiones + 1 }, (_, k) => k * paso).map((valor) => (
            <g key={valor}>
              <line
                x1={M.izquierda}
                x2={ancho - M.derecha}
                y1={base - alto(valor)}
                y2={base - alto(valor)}
                className={valor === 0 ? 'stroke-linea-fuerte' : 'stroke-linea'}
              />
              <text
                x={M.izquierda - 8}
                y={base - alto(valor)}
                dy="0.32em"
                textAnchor="end"
                className="cifra fill-tinta-suave text-[12px]"
              >
                {entero(valor)}
              </text>
            </g>
          ))}
          {serie.map((p, i) => {
            const x = centro(i) - anchoBarra / 2
            const otros = p.total - p.por_revisar
            const altoRevisar = alto(p.por_revisar)
            const hueco = p.por_revisar > 0 && otros > 0 ? SEPARACION : 0
            return (
              <g key={p.inicio} onPointerEnter={() => setActivo(i)} onPointerDown={() => setActivo(i)}>
                {/* Toda la columna responde al puntero, no solo la barra. */}
                <rect
                  x={M.izquierda + banda * i}
                  y={M.arriba}
                  width={banda}
                  height={INTERIOR_Y}
                  className={activo === i ? 'fill-papel' : 'fill-transparent'}
                />
                {p.por_revisar > 0 && (
                  <path d={barra(x, base, anchoBarra, altoRevisar, otros === 0)} className="fill-riesgo-critico" />
                )}
                {otros > 0 && (
                  <path
                    d={barra(x, base - altoRevisar - hueco, anchoBarra, Math.max(1, alto(otros) - hueco), true)}
                    className="fill-petroleo"
                  />
                )}
              </g>
            )
          })}
          {serie.map(
            (p, i) =>
              (serie.length - 1 - i) % cadaCuantos === 0 && (
                <text
                  key={p.inicio}
                  // El último rótulo no debe salirse por la derecha ni el primero por la izquierda.
                  x={Math.min(centro(i), ancho - ANCHO_ROTULO / 2 + 6)}
                  y={ALTO - 8}
                  textAnchor="middle"
                  className="fill-tinta-suave text-[12px]"
                >
                  {tramoCorto(p.inicio, unidad)}
                </text>
              ),
          )}
        </svg>
        {punto && activo !== null && (
          <p
            style={{ left: Math.min(Math.max(centro(activo), 100), ancho - 100) }}
            className="pointer-events-none absolute -top-2 w-max -translate-x-1/2 -translate-y-full rounded-md bg-tinta px-3 py-2 text-center text-sm text-hoja"
          >
            <span className="block font-semibold">{resumen(punto)}</span>
            {tramoLargo(punto.inicio, unidad)}
          </p>
        )}
      </div>

      <Desplegable titulo="Ver los datos en una tabla">
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-tinta-suave">
              <tr>
                <th className="py-2 pr-3 font-medium">Fecha</th>
                <th className="py-2 pr-3 text-right font-medium">Análisis</th>
                <th className="py-2 text-right font-medium">Por revisar</th>
              </tr>
            </thead>
            <tbody className="cifra divide-y divide-linea">
              {serie.toReversed().map((p) => (
                <tr key={p.inicio}>
                  <td className="py-2 pr-3">{tramoLargo(p.inicio, unidad)}</td>
                  <td className="py-2 pr-3 text-right">{entero(p.total)}</td>
                  <td className="py-2 text-right">{entero(p.por_revisar)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Desplegable>
    </figure>
  )
}
