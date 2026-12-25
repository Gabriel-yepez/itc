import { useId, useState, type ReactNode } from 'react'

interface Props {
  etiqueta: string
  nombre?: string
  autoComplete: 'current-password' | 'new-password'
  valor: string
  onCambio: (valor: string) => void
  ayuda?: ReactNode
}

export function CampoContrasena({ etiqueta, nombre, autoComplete, valor, onCambio, ayuda }: Props) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return (
    <div>
      <label htmlFor={id} className="etiqueta">
        {etiqueta}
      </label>
      <div className="relative">
        <input
          id={id}
          name={nombre}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required
          maxLength={128}
          aria-describedby={ayuda ? `${id}-ayuda` : undefined}
          value={valor}
          onChange={(e) => onCambio(e.target.value)}
          className="control pr-20"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
          aria-controls={id}
          aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          className="absolute right-0 bottom-0 min-h-11 px-3 text-sm font-medium text-petroleo hover:underline"
        >
          {visible ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      {ayuda && (
        <div id={`${id}-ayuda`} className="mt-1.5 text-sm text-tinta-suave">
          {ayuda}
        </div>
      )}
    </div>
  )
}
