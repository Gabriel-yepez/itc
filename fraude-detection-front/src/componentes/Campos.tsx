import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

export function Lista({
  etiqueta,
  valor,
  onCambio,
  ayuda,
  className = '',
  children,
}: {
  etiqueta: string
  valor: string | number
  onCambio: (valor: string) => void
  ayuda?: ReactNode
  className?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="etiqueta">
        {etiqueta}
      </label>
      <select
        id={id}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        aria-describedby={ayuda ? `${id}-ayuda` : undefined}
        className="control"
      >
        {children}
      </select>
      {ayuda && (
        <p id={`${id}-ayuda`} className="mt-1.5 text-sm text-tinta-suave">
          {ayuda}
        </p>
      )}
    </div>
  )
}

export function Texto({
  etiqueta,
  onCambio,
  ayuda,
  className = '',
  ...entrada
}: {
  etiqueta: ReactNode
  onCambio: (valor: string) => void
  ayuda?: ReactNode
  className?: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'className' | 'id'>) {
  const id = useId()
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="etiqueta">
        {etiqueta}
      </label>
      <input
        {...entrada}
        id={id}
        onChange={(e) => onCambio(e.target.value)}
        aria-describedby={ayuda ? `${id}-ayuda` : undefined}
        className="control cifra"
      />
      {ayuda && (
        <p id={`${id}-ayuda`} className="mt-1.5 text-sm text-tinta-suave">
          {ayuda}
        </p>
      )}
    </div>
  )
}

export function Casilla({
  marcada,
  onCambio,
  ayuda,
  children,
}: {
  marcada: boolean
  onCambio: (valor: boolean) => void
  ayuda?: ReactNode
  children: ReactNode
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 py-1">
      <input
        type="checkbox"
        checked={marcada}
        onChange={(e) => onCambio(e.target.checked)}
        className="mt-0.5 size-5 shrink-0 accent-petroleo"
      />
      <span>
        {children}
        {ayuda && <span className="block text-sm text-tinta-suave">{ayuda}</span>}
      </span>
    </label>
  )
}

/** Elección única con todas las alternativas a la vista. Son radios: funcionan con las flechas del teclado. */
export function Opciones<T extends string>({
  leyenda,
  valor,
  onCambio,
  opciones,
}: {
  leyenda: string
  valor: T
  onCambio: (valor: T) => void
  opciones: readonly { valor: T; texto: ReactNode }[]
}) {
  const nombre = useId()
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{leyenda}</legend>
      <div className="inline-flex max-w-full flex-wrap gap-1 rounded-lg bg-papel-hondo p-1">
        {opciones.map((o) => (
          <label
            key={o.valor}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-3.5 py-1.5 text-[0.95rem] text-tinta-media transition-colors hover:text-petroleo has-checked:bg-hoja has-checked:font-semibold has-checked:text-tinta has-focus-visible:outline-2 has-focus-visible:outline-petroleo"
          >
            <input
              type="radio"
              name={nombre}
              value={o.valor}
              checked={o.valor === valor}
              onChange={() => onCambio(o.valor)}
              className="sr-only"
            />
            {o.texto}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
