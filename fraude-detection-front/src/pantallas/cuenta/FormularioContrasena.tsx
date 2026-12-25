import { useState, type FormEvent } from 'react'

import { api, ErrorApi, type ErrorValidacion } from '../../api'
import { Aviso } from '../../componentes/Aviso'
import { CampoContrasena } from '../../componentes/CampoContrasena'

const MINIMO = 12

interface Props {
  /** El cambio cierra todas las sesiones: hay que volver a ingresar con la contraseña nueva. */
  onCambiada: () => void
}

export function FormularioContrasena({ onCambiada }: Props) {
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<{ mensaje: string; validaciones: readonly ErrorValidacion[] } | null>(null)

  function problemaLocal(): string | null {
    if (!actual || !nueva || !confirmacion) return 'Complete los tres campos.'
    if (nueva.length < MINIMO) return `La nueva contraseña debe tener al menos ${MINIMO} caracteres.`
    if (nueva === actual) return 'La nueva contraseña debe ser distinta de la actual.'
    if (nueva !== confirmacion) return 'La confirmación no coincide con la nueva contraseña.'
    return null
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    const problema = problemaLocal()
    if (problema) {
      setError({ mensaje: problema, validaciones: [] })
      return
    }
    setEnviando(true)
    setError(null)
    try {
      await api.auth.cambiarContrasena({ contrasena_actual: actual, contrasena_nueva: nueva })
      onCambiada()
    } catch (causa) {
      const e = causa instanceof ErrorApi ? causa : null
      setError({
        mensaje: e?.message ?? 'No fue posible cambiar la contraseña.',
        validaciones: e?.validaciones ?? [],
      })
      setEnviando(false)
    }
  }

  const faltan = MINIMO - nueva.length
  const coincide = confirmacion !== '' && confirmacion === nueva

  return (
    <form onSubmit={enviar} noValidate className="mt-7 grid gap-5">
      <div className="grid empty:hidden" aria-live="polite">
        {error && (
          <Aviso titulo="No se pudo cambiar" validaciones={error.validaciones}>
            {error.mensaje}
          </Aviso>
        )}
      </div>
      <CampoContrasena
        etiqueta="Contraseña actual"
        autoComplete="current-password"
        valor={actual}
        onCambio={setActual}
      />
      <CampoContrasena
        etiqueta="Nueva contraseña"
        autoComplete="new-password"
        valor={nueva}
        onCambio={setNueva}
        ayuda={
          nueva && faltan <= 0 ? (
            <span className="text-riesgo-bajo">Longitud suficiente.</span>
          ) : nueva ? (
            `Faltan ${faltan} ${faltan === 1 ? 'carácter' : 'caracteres'}.`
          ) : (
            `Al menos ${MINIMO} caracteres. Una frase larga es más segura y fácil de recordar.`
          )
        }
      />
      <CampoContrasena
        etiqueta="Repita la nueva contraseña"
        autoComplete="new-password"
        valor={confirmacion}
        onCambio={setConfirmacion}
        ayuda={coincide && <span className="text-riesgo-bajo">Coincide.</span>}
      />
      <button type="submit" disabled={enviando} className="boton-primario w-full">
        {enviando ? 'Guardando…' : 'Guardar contraseña'}
      </button>
      <p className="text-sm text-tinta-suave">Después volverá a iniciar sesión con la contraseña nueva.</p>
    </form>
  )
}
