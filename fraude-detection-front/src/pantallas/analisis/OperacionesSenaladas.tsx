import { useState } from 'react'

import type { Moneda, OperacionSenalada } from '../../api'
import { CANAL } from '../../utilidades/etiquetas'
import { motivosOperacion } from '../../utilidades/explicacion'
import { dia, entero, monto } from '../../utilidades/formato'

const INICIALES = 10

interface Props {
  operaciones: OperacionSenalada[]
  monedaBase: Moneda
}

/** Por dónde empezar: cada operación con lo necesario para hallarla y el motivo de estar aquí. */
export function OperacionesSenaladas({ operaciones, monedaBase }: Props) {
  const [todas, setTodas] = useState(false)
  const visibles = todas ? operaciones : operaciones.slice(0, INICIALES)
  const restantes = operaciones.length - visibles.length
  return (
    <>
      <ol className="hoja divide-y divide-linea">
        {visibles.map((op) => (
          // La fila viene del cliente en la API y podría repetirse: se completa con el resto.
          <Operacion key={`${op.fila}-${op.id}-${op.monto}`} operacion={op} monedaBase={monedaBase} />
        ))}
      </ol>
      {restantes > 0 && (
        <button type="button" className="boton-secundario mt-4 w-full sm:w-auto" onClick={() => setTodas(true)}>
          {restantes === 1 ? 'Ver la que falta' : `Ver las ${entero(restantes)} restantes`}
        </button>
      )}
    </>
  )
}

function Operacion({ operacion: op, monedaBase }: { operacion: OperacionSenalada; monedaBase: Moneda }) {
  const datos = [
    op.fecha && dia(op.fecha),
    op.canal !== 'otro' && CANAL[op.canal],
    op.cuenta && `Cuenta ${op.cuenta}`,
    op.id && `Referencia ${op.id}`,
    `Fila ${entero(op.fila)}`,
  ].filter((dato): dato is string => Boolean(dato))
  return (
    <li className="grid gap-x-6 gap-y-2 px-4 py-4 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="cifra text-lg font-semibold">{monto(op.monto, op.moneda)}</p>
        {op.monto_convertido !== null && (
          <p className="cifra text-sm text-tinta-suave">Equivale a {monto(op.monto_convertido, monedaBase)}</p>
        )}
        {/* Cada dato entero en su línea: una cuenta partida en dos no se puede buscar. */}
        <ul className="cifra mt-0.5 flex flex-wrap gap-x-4 text-[0.95rem] text-tinta-media">
          {datos.map((dato) => (
            <li key={dato} className="max-w-full break-words">
              {dato}
            </li>
          ))}
        </ul>
      </div>
      <ul className="flex flex-wrap content-start gap-1.5" aria-label="Motivos">
        {motivosOperacion(op).map((motivo) => (
          <li key={motivo} className="rounded-md bg-riesgo-critico-claro px-2.5 py-1 text-sm text-riesgo-critico">
            {motivo}
          </li>
        ))}
      </ul>
    </li>
  )
}
