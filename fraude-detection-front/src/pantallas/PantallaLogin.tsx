import { useId, useState, type FormEvent } from 'react'

import { ErrorApi, type Credenciales, type ErrorValidacion } from '../api'
import { Aviso } from '../componentes/Aviso'
import { CampoContrasena } from '../componentes/CampoContrasena'
import { Marca } from '../componentes/Marca'
import { Roseta } from '../componentes/Roseta'
import type { AvisoSesion } from '../sesion/useSesion'

interface Props {
  aviso?: AvisoSesion
  onIniciarSesion: (credenciales: Credenciales) => Promise<void>
}

export function PantallaLogin({ aviso, onIniciarSesion }: Props) {
  return (
    <main className="relative isolate grid min-h-dvh content-start gap-y-8 overflow-hidden px-5 pt-6 pb-10 sm:px-10 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:content-stretch lg:gap-x-20 lg:py-10 lg:pl-[max(2.5rem,calc((100vw-76rem)/2))]">
      {/* En móvil asoma por una esquina; en escritorio ocupa su lado y sangra por el borde. */}
      <Roseta className="pointer-events-none absolute -top-36 -right-36 -z-10 size-80 opacity-60 sm:size-[26rem] lg:hidden" />

      <div className="flex flex-col lg:min-h-full">
        <Marca />
        <div className="mt-16 sm:mt-24 lg:my-auto lg:py-10">
          <h1 className="titulo max-w-[15ch] text-[2.1rem] leading-[1.08] sm:text-[2.6rem]">Detecte montos fabricados</h1>
          <p className="mt-3 max-w-sm text-tinta-media">Ingrese para revisar extractos bancarios.</p>
          <FormularioAcceso aviso={aviso} onIniciarSesion={onIniciarSesion} />
        </div>
      </div>

      <section className="lg:relative lg:flex lg:flex-col lg:justify-end" aria-label="Cómo funciona">
        <Roseta
          trazo={0.26}
          className="pointer-events-none absolute top-1/2 left-0 -z-10 hidden size-[min(64rem,118vh)] -translate-y-[56%] lg:block"
        />
        <div className="max-w-md lg:hoja lg:ml-auto lg:p-6">
          <h2 className="font-semibold">Cómo funciona</h2>
          <p className="mt-1.5 text-[0.95rem] leading-relaxed text-tinta-media">
            En las operaciones reales, casi uno de cada tres montos empieza por 1 y muy pocos por 9. Ese patrón se
            conoce como Ley de Benford. Quien inventa cifras lo rompe sin darse cuenta, y eso es lo que buscamos.
          </p>
        </div>
      </section>
    </main>
  )
}

function FormularioAcceso({ aviso, onIniciarSesion }: Props) {
  const id = useId()
  const [usuario, setUsuario] = useState('')
  const [contrasena, setContrasena] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<{ mensaje: string; validaciones: readonly ErrorValidacion[] } | null>(null)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    if (!usuario.trim() || !contrasena) {
      setError({ mensaje: 'Escriba su usuario y su contraseña.', validaciones: [] })
      return
    }
    setEnviando(true)
    setError(null)
    try {
      await onIniciarSesion({ usuario: usuario.trim(), contrasena })
    } catch (causa) {
      const e = causa instanceof ErrorApi ? causa : null
      setError({ mensaje: e?.message ?? 'No fue posible iniciar sesión.', validaciones: e?.validaciones ?? [] })
      setContrasena('')
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="hoja mt-7 grid gap-5 p-5 sm:p-7">
      <div className="grid empty:hidden" aria-live="polite">
        {aviso && !error && (
          <Aviso tipo={aviso.tipo} titulo={aviso.titulo}>
            {aviso.mensaje}
          </Aviso>
        )}
        {error && (
          <Aviso titulo="No se pudo ingresar" validaciones={error.validaciones}>
            {error.mensaje}
          </Aviso>
        )}
      </div>

      <div>
        <label htmlFor={`${id}-usuario`} className="etiqueta">
          Usuario
        </label>
        <input
          id={`${id}-usuario`}
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={64}
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          className="control"
        />
      </div>
      <CampoContrasena
        etiqueta="Contraseña"
        nombre="password"
        autoComplete="current-password"
        valor={contrasena}
        onCambio={setContrasena}
      />

      <button type="submit" disabled={enviando} className="boton-primario w-full">
        {enviando ? 'Verificando…' : 'Iniciar sesión'}
      </button>
      <p className="text-sm text-tinta-suave">
        ¿No tiene cuenta u olvidó la contraseña? Pídala al administrador. La sesión se cierra sola tras 30 minutos sin uso.
      </p>
    </form>
  )
}
