import type { ReactNode } from 'react'

import { Marca } from './Marca'
import { Roseta } from './Roseta'

interface Props {
  /** Botón de la cabecera: «Salir», «Volver»… */
  accion?: { texto: string; onClick: () => void }
  titulo: string
  /** Qué se pide y por qué. */
  explicacion?: ReactNode
  children: ReactNode
}

/** Pantallas de ingreso y de cuenta: una sola tarea sobre el papel de seguridad. */
export function MarcoCuenta({ accion, titulo, explicacion, children }: Props) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-hidden px-4 sm:px-8">
      <Roseta trazo={0.4} className="pointer-events-none absolute -right-40 -bottom-48 -z-10 size-[34rem] opacity-25 sm:size-[46rem]" />
      <header className="mx-auto flex h-16 w-full max-w-lg items-center justify-between sm:h-20">
        <Marca />
        {accion && (
          <button type="button" onClick={accion.onClick} className="enlace -mr-2 min-h-11 px-2 text-sm">
            {accion.texto}
          </button>
        )}
      </header>
      <main className="mx-auto w-full max-w-lg pt-2 pb-12 sm:pt-8">
        <div className="hoja p-5 sm:p-9">
          <h1 className="titulo text-2xl leading-tight sm:text-3xl">{titulo}</h1>
          {explicacion && <div className="mt-2.5 text-tinta-media">{explicacion}</div>}
          {children}
        </div>
      </main>
    </div>
  )
}
