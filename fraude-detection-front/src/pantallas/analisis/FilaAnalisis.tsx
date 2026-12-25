import { Link } from 'react-router'

import type { ResumenAnalisis } from '../../api'
import { EtiquetaNivel } from '../../componentes/Nivel'
import { rutaAnalisis } from '../../rutas'
import { decimal, entero, fechaHora, numeroExpediente } from '../../utilidades/formato'

/** Un análisis en una lista; toda la fila lleva a su detalle. */
export function FilaAnalisis({ analisis: a }: { analisis: ResumenAnalisis }) {
  return (
    <li>
      <Link
        to={rutaAnalisis(a.id)}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 px-4 py-4 transition-colors hover:bg-papel/70 focus-visible:-outline-offset-2 sm:px-6 md:grid-cols-[minmax(0,1fr)_9rem_8.5rem_4rem]"
      >
        <span className="min-w-0">
          <span className="block truncate text-lg font-medium group-hover:text-petroleo">
            {a.descripcion || `Análisis ${numeroExpediente(a.id)}`}
          </span>
          <span className="block text-sm text-tinta-suave">
            N.º {numeroExpediente(a.id)}, {fechaHora(a.creado_en)}
            <span className="md:hidden">, {entero(a.total_transacciones)} operaciones</span>
          </span>
        </span>
        <span className="cifra hidden text-right text-sm text-tinta-suave md:block">
          {entero(a.total_transacciones)} operaciones
        </span>
        <span className="justify-self-end">
          {!a.datos_suficientes ? (
            <span className="inline-block rounded-full bg-papel-hondo px-2.5 py-0.5 text-sm font-medium whitespace-nowrap text-tinta-media">
              Faltan datos
            </span>
          ) : (
            <EtiquetaNivel nivel={a.nivel_riesgo} />
          )}
        </span>
        <span className="cifra hidden text-right md:block" title="Puntaje de riesgo de 0 a 100">
          <span className="text-lg font-semibold">{decimal(a.puntaje, 0)}</span>
          <span className="text-sm text-tinta-suave">/100</span>
        </span>
      </Link>
    </li>
  )
}
