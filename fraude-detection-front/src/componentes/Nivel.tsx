import type { CSSProperties } from 'react'

import type { CortesNivelRiesgo, NivelRiesgo } from '../api'
import { ETIQUETA_NIVEL, FONDO_NIVEL } from '../utilidades/clasesNivel'
import { NIVEL, NIVEL_CORTO } from '../utilidades/etiquetas'
import { decimal } from '../utilidades/formato'

export function EtiquetaNivel({ nivel }: { nivel: NivelRiesgo }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap ${ETIQUETA_NIVEL[nivel]}`}>
      {NIVEL[nivel]}
    </span>
  )
}

/** El puntaje situado en la escala de 0 a 100, con los cortes del perfil usado. */
export function EscalaRiesgo({ puntaje, nivel, cortes }: { puntaje: number; nivel: NivelRiesgo; cortes: CortesNivelRiesgo }) {
  const tramos: { nivel: NivelRiesgo; desde: number; hasta: number }[] = [
    { nivel: 'bajo', desde: 0, hasta: cortes.medio },
    { nivel: 'medio', desde: cortes.medio, hasta: cortes.alto },
    { nivel: 'alto', desde: cortes.alto, hasta: cortes.critico },
    { nivel: 'critico', desde: cortes.critico, hasta: 100 },
  ]
  return (
    <div role="img" aria-label={`Puntaje ${decimal(puntaje, 0)} de 100: ${NIVEL[nivel].toLowerCase()}`}>
      <div className="relative pt-9">
        <span
          style={{ '--x': `${Math.min(97, Math.max(3, puntaje))}%` } as CSSProperties}
          className="absolute top-0 left-(--x) grid -translate-x-1/2 justify-items-center"
        >
          <span className="cifra titulo text-lg leading-none">{decimal(puntaje, 0)}</span>
          <span className="mt-1 h-0 w-0 border-x-[6px] border-t-[7px] border-x-transparent border-t-tinta" />
        </span>
        <div className="flex gap-0.5">
          {tramos.map((t) => (
            <span
              key={t.nivel}
              style={{ '--ancho': t.hasta - t.desde } as CSSProperties}
              className="grow-(--ancho) basis-0"
            >
              <span
                className={`block h-2.5 rounded-xs ${FONDO_NIVEL[t.nivel]} ${t.nivel === nivel ? '' : 'opacity-30'}`}
              />
              <span className={`mt-1.5 block text-xs ${t.nivel === nivel ? 'font-semibold text-tinta' : 'text-tinta-suave'}`}>
                {NIVEL_CORTO[t.nivel]}
              </span>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
