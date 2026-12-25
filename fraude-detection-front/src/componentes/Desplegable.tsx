import type { ReactNode } from 'react'

interface Props {
  titulo: ReactNode
  /** Lo que conviene saber sin abrirlo. */
  resumen?: ReactNode
  className?: string
  children: ReactNode
}

/** Sección que se abre a petición: lo avanzado está a mano sin estorbar. */
export function Desplegable({ titulo, resumen, className = '', children }: Props) {
  return (
    <details className={`group min-w-0 ${className}`}>
      <summary className="flex min-h-12 list-none items-center gap-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{titulo}</span>
          {resumen && <span className="block text-sm text-tinta-suave">{resumen}</span>}
        </span>
        <svg viewBox="0 0 16 16" className="size-4 shrink-0 fill-none stroke-tinta-suave transition-transform group-open:rotate-180" aria-hidden="true">
          <path d="m3 6 5 5 5-5" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>
      <div className="pt-2 pb-4">{children}</div>
    </details>
  )
}
