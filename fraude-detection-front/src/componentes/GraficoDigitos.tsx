import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import type { ResultadoPrueba } from '../api'
import { PRUEBA } from '../utilidades/etiquetas'
import { digitoDestacado, esAnormal, leerDigito, textoDigito } from '../utilidades/explicacion'
import { decimal, entero, porcentaje } from '../utilidades/formato'
import { Aviso } from './Aviso'
import { Desplegable } from './Desplegable'
import { useAncho } from './useAncho'

const PASOS = [0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2]
const M = { arriba: 18, derecha: 8, abajo: 38, izquierda: 44 }

const TONO = {
  alerta: 'text-riesgo-critico',
  normal: 'text-riesgo-bajo',
  sin_datos: 'text-tinta-media',
} as const

interface Props {
  prueba: ResultadoPrueba
}

/** Frecuencia observada de cada dígito (barras) frente a la que predice Benford (raya). */
export function GraficoDigitos({ prueba }: Props) {
  const { frecuencias } = prueba
  /** Barra que se explica: la última señalada, para poder leerla con calma. */
  const [elegida, setElegida] = useState(() => digitoDestacado(prueba))
  const contenedor = useRef<HTMLElement>(null)
  const ANCHO = useAncho(contenedor)
  const angosto = ANCHO < 560
  const ALTO = angosto ? 230 : 300
  const INTERIOR_X = ANCHO - M.izquierda - M.derecha
  const INTERIOR_Y = ALTO - M.arriba - M.abajo
  const n = frecuencias.length
  const pocos = n <= 10
  const paso = INTERIOR_X / n
  const anchoBarra = paso * (pocos ? 0.56 : 0.72)
  const tope = Math.max(...frecuencias.map((f) => Math.max(f.proporcion, f.esperada))) || 1
  // Marcas en números redondos: el primer paso con el que bastan cinco divisiones.
  const salto = PASOS.find((p) => p * 5 >= tope) ?? 0.2
  const divisiones = Math.ceil(tope / salto)
  const maximo = salto * divisiones
  const y = (valor: number) => M.arriba + INTERIOR_Y * (1 - valor / maximo)
  const centro = (i: number) => M.izquierda + paso * i + paso / 2
  const marcas = Array.from({ length: divisiones + 1 }, (_, k) => salto * k)
  const etiquetaDigito = (d: number) => textoDigito(prueba.prueba, d)
  const mostrarEtiqueta = (d: number) => pocos || d % 10 === 0

  const lectura = leerDigito(prueba, frecuencias[elegida])

  // Se elige por posición y no por barra: con 90 barras finas acertar a una sería difícil.
  function senalar(evento: PointerEvent<HTMLDivElement>) {
    const caja = evento.currentTarget.getBoundingClientRect()
    const x = ((evento.clientX - caja.left) / caja.width) * ANCHO
    setElegida(Math.min(n - 1, Math.max(0, Math.floor((x - M.izquierda) / paso))))
  }

  function mover(evento: KeyboardEvent) {
    const destino = { ArrowRight: elegida + 1, ArrowLeft: elegida - 1, Home: 0, End: n - 1 }[evento.key]
    if (destino === undefined) return
    evento.preventDefault()
    setElegida(Math.min(n - 1, Math.max(0, destino)))
  }

  return (
    <figure ref={contenedor} className="grid min-w-0 gap-3">
      {!prueba.muestra_suficiente && (
        <Aviso tipo="advertencia" titulo="Hay muy pocos montos para comparar">
          {`Solo ${entero(prueba.n)} ${prueba.n === 1 ? 'monto sirve' : 'montos sirven'} para esta prueba. Con tan pocos es normal que las barras queden lejos de la raya: no significa que haya algo raro.`}
        </Aviso>
      )}
      {/* Altura mínima para que el gráfico no salte al cambiar de barra. */}
      <div className="min-h-44 rounded-lg bg-papel px-4 py-3.5 sm:min-h-28 sm:px-5">
        <p>
          <strong className="font-semibold">{lectura.titulo}</strong>{' '}
          <span className="text-tinta-suave">como {lectura.ejemplo}</span>
        </p>
        <p className="mt-1 text-tinta-media">{lectura.comparacion}</p>
        <p className={`mt-1 font-medium ${TONO[lectura.estado]}`}>{lectura.conclusion}</p>
      </div>
      <p className="text-sm text-tinta-suave">Señale o toque otra barra para leerla.</p>
      <div
        role="slider"
        tabIndex={0}
        aria-label={`${PRUEBA[prueba.prueba]}: barra que se explica`}
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={elegida + 1}
        aria-valuetext={`${lectura.titulo}. ${lectura.comparacion} ${lectura.conclusion}`}
        onPointerMove={senalar}
        onPointerDown={senalar}
        onKeyDown={mover}
        className="cursor-pointer touch-pan-y rounded-sm"
      >
        <svg
          viewBox={`0 0 ${ANCHO} ${ALTO}`}
          className="h-auto w-full overflow-visible"
          aria-hidden="true"
        >
          {marcas.map((valor) => (
            <g key={valor}>
              <line
                x1={M.izquierda}
                x2={ANCHO - M.derecha}
                y1={y(valor)}
                y2={y(valor)}
                className={valor === 0 ? 'stroke-linea-fuerte' : 'stroke-linea'}
              />
              <text
                x={M.izquierda - 8}
                y={y(valor)}
                dy="0.32em"
                textAnchor="end"
                className="cifra fill-tinta-suave text-[12px]"
              >
                {porcentaje(valor, salto < 0.01 ? 1 : 0)}
              </text>
            </g>
          ))}

          {frecuencias.map((f, i) => {
            const alto = INTERIOR_Y * (f.proporcion / maximo)
            return (
              <g key={f.digito}>
                <rect
                  x={centro(i) - paso / 2}
                  y={M.arriba}
                  width={paso}
                  height={INTERIOR_Y}
                  className={i === elegida ? 'fill-papel-hondo' : 'fill-transparent'}
                />
                <rect
                  x={centro(i) - anchoBarra / 2}
                  y={M.arriba + INTERIOR_Y - alto}
                  width={anchoBarra}
                  height={alto}
                  className={`origin-bottom animate-crecer [transform-box:fill-box] ${esAnormal(prueba, f) ? 'fill-riesgo-critico' : 'fill-petroleo'}`}
                />
                {pocos && (
                  <line
                    x1={centro(i) - paso * 0.4}
                    x2={centro(i) + paso * 0.4}
                    y1={y(f.esperada)}
                    y2={y(f.esperada)}
                    className="stroke-hoja"
                    strokeWidth={6}
                  />
                )}
                {pocos && (
                  <line
                    x1={centro(i) - paso * 0.4}
                    x2={centro(i) + paso * 0.4}
                    y1={y(f.esperada)}
                    y2={y(f.esperada)}
                    className="stroke-tinta"
                    strokeWidth={2.5}
                  />
                )}
                {/* Lo atípico se distingue también sin color: círculo en el dígito o punto sobre la barra. */}
                {esAnormal(prueba, f) &&
                  (pocos ? (
                    <circle cx={centro(i)} cy={ALTO - M.abajo + 18} r={13} className="fill-riesgo-critico" />
                  ) : (
                    <circle cx={centro(i)} cy={y(Math.max(f.proporcion, f.esperada)) - 7} r={2.5} className="fill-riesgo-critico" />
                  ))}
                {mostrarEtiqueta(f.digito) && (
                  <text
                    x={centro(i)}
                    y={ALTO - M.abajo + 18}
                    dy="0.35em"
                    textAnchor="middle"
                    className={`cifra ${pocos ? 'text-[16px] font-semibold' : 'text-[12px]'} ${pocos && esAnormal(prueba, f) ? 'fill-hoja' : 'fill-tinta'}`}
                  >
                    {etiquetaDigito(f.digito)}
                  </text>
                )}
              </g>
            )
          })}

          {!pocos && (
            <polyline
              points={frecuencias.map((f, i) => `${centro(i)},${y(f.esperada)}`).join(' ')}
              className="pointer-events-none fill-none stroke-tinta"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
        </svg>
      </div>

      <figcaption className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-sm text-tinta-media">
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-xs bg-petroleo" aria-hidden="true" /> Sus montos
        </span>
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-5 bg-tinta" aria-hidden="true" /> Lo natural
        </span>
        {frecuencias.some((f) => esAnormal(prueba, f)) && (
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-full bg-riesgo-critico" aria-hidden="true" /> Fuera de lo normal
          </span>
        )}
      </figcaption>

      <Desplegable titulo="Ver los datos en una tabla">
        <div className="max-h-80 overflow-auto rounded-md border border-linea">
          <table className="cifra w-full text-right text-sm">
            <thead className="sticky top-0 bg-papel text-tinta-media">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">Dígito</th>
                <th className="px-3 py-2 font-semibold">Montos</th>
                <th className="px-3 py-2 font-semibold">Observado</th>
                <th className="px-3 py-2 font-semibold">Natural</th>
                <th className="px-3 py-2 font-semibold">z</th>
              </tr>
            </thead>
            <tbody>
              {frecuencias.map((f) => (
                <tr key={f.digito} className={`border-t border-linea ${esAnormal(prueba, f) ? 'font-semibold text-riesgo-critico' : ''}`}>
                  <td className="px-3 py-1.5 text-left">{etiquetaDigito(f.digito)}</td>
                  <td className="px-3 py-1.5">{entero(f.observados)}</td>
                  <td className="px-3 py-1.5">{porcentaje(f.proporcion, 2)}</td>
                  <td className="px-3 py-1.5">{porcentaje(f.esperada, 2)}</td>
                  <td className="px-3 py-1.5">{decimal(f.z, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Desplegable>
    </figure>
  )
}
