import { useId } from 'react'

/** Código de 6 dígitos de la app de autenticación. */
export function CampoCodigo({ valor, onCambio }: { valor: string; onCambio: (valor: string) => void }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="etiqueta">
        Código de 6 dígitos
      </label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="one-time-code"
        placeholder="000000"
        value={valor}
        onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="control cifra text-center text-3xl tracking-[0.3em]"
      />
    </div>
  )
}
