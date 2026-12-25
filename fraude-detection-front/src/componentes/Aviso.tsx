import type { ReactNode } from 'react'

import type { ErrorValidacion } from '../api'

type TipoAviso = 'error' | 'advertencia' | 'info'

const ESTILO: Record<TipoAviso, { caja: string; titulo: string }> = {
  error: { caja: 'border-riesgo-critico/30 bg-riesgo-critico-claro', titulo: 'text-riesgo-critico' },
  advertencia: { caja: 'border-riesgo-medio/35 bg-riesgo-medio-claro', titulo: 'text-riesgo-medio' },
  info: { caja: 'border-petroleo/30 bg-petroleo-claro', titulo: 'text-petroleo' },
}

interface Props {
  tipo?: TipoAviso
  titulo?: string
  validaciones?: readonly ErrorValidacion[]
  children: ReactNode
}

export function Aviso({ tipo = 'error', titulo, validaciones = [], children }: Props) {
  const estilo = ESTILO[tipo]
  return (
    <div
      role={tipo === 'error' ? 'alert' : 'status'}
      className={`rounded-md border px-4 py-3 text-sm leading-relaxed text-tinta-media ${estilo.caja}`}
    >
      {titulo && <p className={`mb-0.5 font-semibold ${estilo.titulo}`}>{titulo}</p>}
      <div>{children}</div>
      {validaciones.length > 0 && (
        <ul className="mt-1.5 grid gap-1">
          {validaciones.slice(0, 8).map((v) => (
            <li key={`${v.campo}-${v.mensaje}`}>
              {v.campo && <strong className="font-semibold text-tinta">{v.campo}</strong>} {v.mensaje}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
