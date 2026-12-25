import { useId, useRef, useState, type FormEvent } from 'react'

import { ErrorApi } from '../api'
import { Aviso } from '../componentes/Aviso'
import { MarcoCuenta } from '../componentes/MarcoCuenta'

interface Props {
  onVerificar: (codigo: string) => Promise<void>
  onVolver: () => void
}

/** Segundo paso del ingreso: código de la app de autenticación o uno de recuperación. */
export function PantallaSegundoFactor({ onVerificar, onVolver }: Props) {
  const id = useId()
  const [codigo, setCodigo] = useState('')
  const [recuperacion, setRecuperacion] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const campo = useRef<HTMLInputElement>(null)

  async function verificar(valor: string) {
    if (enviando) return
    setEnviando(true)
    setError(null)
    try {
      await onVerificar(valor)
    } catch (causa) {
      setError(causa instanceof ErrorApi ? causa.message : 'No fue posible verificar el código.')
      setCodigo('')
      setEnviando(false)
      campo.current?.focus()
    }
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    const valor = codigo.trim()
    if (recuperacion ? valor.replace(/[-\s]/g, '').length !== 10 : valor.length !== 6) {
      setError(recuperacion ? 'El código de recuperación tiene 10 caracteres.' : 'El código tiene 6 dígitos.')
      return
    }
    void verificar(valor)
  }

  function cambiarCodigo(valor: string) {
    if (recuperacion) {
      setCodigo(valor.slice(0, 11))
      return
    }
    const digitos = valor.replace(/\D/g, '').slice(0, 6)
    setCodigo(digitos)
    // Al completar los 6 dígitos se envía solo: es lo que espera quien copia el código de la app.
    if (digitos.length === 6) void verificar(digitos)
  }

  function alternarRecuperacion() {
    setRecuperacion((r) => !r)
    setCodigo('')
    setError(null)
    campo.current?.focus()
  }

  return (
    <MarcoCuenta
      accion={{ texto: 'Volver', onClick: onVolver }}
      titulo="Ingrese el código"
      explicacion={
        recuperacion
          ? 'Escriba uno de los códigos de recuperación que guardó. Cada uno sirve una sola vez.'
          : 'Abra su app de autenticación y escriba el código de 6 dígitos de esta cuenta.'
      }
    >
      <form onSubmit={enviar} noValidate className="mt-7 grid gap-5">
        <div className="grid empty:hidden" aria-live="polite">
          {error && <Aviso titulo="No se pudo verificar">{error}</Aviso>}
        </div>
        <div>
          <label htmlFor={`${id}-codigo`} className="etiqueta">
            {recuperacion ? 'Código de recuperación' : 'Código de 6 dígitos'}
          </label>
          <input
            ref={campo}
            id={`${id}-codigo`}
            autoFocus
            inputMode={recuperacion ? 'text' : 'numeric'}
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={recuperacion ? 'abcde-fghjk' : '000000'}
            value={codigo}
            onChange={(e) => cambiarCodigo(e.target.value)}
            className={`control ${recuperacion ? '' : 'cifra text-center text-3xl tracking-[0.3em]'}`}
          />
        </div>
        <button type="submit" disabled={enviando} className="boton-primario w-full">
          {enviando ? 'Verificando…' : 'Verificar'}
        </button>
        <p className="text-sm text-tinta-suave">
          ¿No tiene el teléfono?{' '}
          <button type="button" onClick={alternarRecuperacion} className="enlace">
            {recuperacion ? 'Usar el código de la app' : 'Usar un código de recuperación'}
          </button>
          . Si perdió ambos, pida a otro administrador que restablezca su verificación.
        </p>
      </form>
    </MarcoCuenta>
  )
}
