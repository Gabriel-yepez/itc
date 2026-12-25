import { useState, type FormEvent } from 'react'

import { api, ErrorApi, type ConfiguracionSegundoFactor, type UsuarioPublico } from '../../api'
import { Aviso } from '../../componentes/Aviso'
import { CampoCodigo } from '../../componentes/CampoCodigo'
import { CampoContrasena } from '../../componentes/CampoContrasena'

export type Paso =
  | { tipo: 'contrasena' }
  | { tipo: 'escanear'; configuracion: ConfiguracionSegundoFactor }
  | { tipo: 'codigos'; codigos: string[] }

const NUMERO: Record<Paso['tipo'], number> = { contrasena: 1, escanear: 2, codigos: 3 }

interface Props {
  usuario: UsuarioPublico
  paso: Paso
  onPaso: (paso: Paso) => void
  /** Activarlo cierra todas las sesiones: se vuelve a ingresar, ya con código. */
  onActivado: () => void
}

/** Los tres pasos para activar el doble factor. El título de cada uno lo pone quien los muestra. */
export function PasosSegundoFactor({ usuario, paso, onPaso, onActivado }: Props) {
  const numero = NUMERO[paso.tipo]
  return (
    <>
      <div className="mt-6">
        <p className="text-sm text-tinta-suave">Paso {numero} de 3</p>
        <div className="mt-1.5 flex gap-1" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= numero ? 'bg-petroleo' : 'bg-papel-hondo'}`} />
          ))}
        </div>
      </div>
      {paso.tipo === 'contrasena' && (
        <PasoContrasena onListo={(configuracion) => onPaso({ tipo: 'escanear', configuracion })} />
      )}
      {paso.tipo === 'escanear' && (
        <PasoEscanear configuracion={paso.configuracion} onListo={(codigos) => onPaso({ tipo: 'codigos', codigos })} />
      )}
      {paso.tipo === 'codigos' && <PasoCodigos codigos={paso.codigos} usuario={usuario} onListo={onActivado} />}
    </>
  )
}

function PasoContrasena({ onListo }: { onListo: (configuracion: ConfiguracionSegundoFactor) => void }) {
  const [contrasena, setContrasena] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    if (!contrasena) {
      setError('Escriba su contraseña.')
      return
    }
    setEnviando(true)
    setError(null)
    try {
      onListo(await api.auth.configurarSegundoFactor(contrasena))
    } catch (causa) {
      setError(causa instanceof ErrorApi ? causa.message : 'No fue posible iniciar la configuración.')
      setContrasena('')
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="mt-6 grid gap-5">
      <div className="grid empty:hidden" aria-live="polite">
        {error && <Aviso titulo="No se pudo continuar">{error}</Aviso>}
      </div>
      <CampoContrasena
        etiqueta="Confirme su contraseña"
        autoComplete="current-password"
        valor={contrasena}
        onCambio={setContrasena}
      />
      <button type="submit" disabled={enviando} className="boton-primario w-full">
        {enviando ? 'Preparando…' : 'Continuar'}
      </button>
    </form>
  )
}

function PasoEscanear({
  configuracion,
  onListo,
}: {
  configuracion: ConfiguracionSegundoFactor
  onListo: (codigos: string[]) => void
}) {
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const secretoEnGrupos = configuracion.secreto.match(/.{1,4}/g)?.join(' ') ?? configuracion.secreto

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    if (codigo.length !== 6) {
      setError('Escriba el código de 6 dígitos que muestra la app.')
      return
    }
    setEnviando(true)
    setError(null)
    try {
      onListo((await api.auth.activarSegundoFactor(codigo)).codigos_recuperacion)
    } catch (causa) {
      setError(causa instanceof ErrorApi ? causa.message : 'No fue posible activar la verificación.')
      setCodigo('')
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="mt-6 grid gap-6">
      <div className="grid gap-6 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
        <img
          src={configuracion.qr}
          alt="Código QR para la app de autenticación"
          className="mx-auto size-44 rounded-md border border-linea bg-hoja p-1 sm:mx-0"
        />
        <ol className="grid list-decimal gap-3 pl-5 text-[0.95rem] text-tinta-media marker:font-semibold marker:text-petroleo">
          <li>En la app, elija «Agregar cuenta» y escanee el código.</li>
          <li>
            Si no puede escanearlo, escriba esta clave:
            <code className="mt-1.5 block rounded-md bg-papel px-2.5 py-2 font-sans text-sm break-all text-tinta select-all">
              {secretoEnGrupos}
            </code>
          </li>
          <li>Escriba aquí el código que aparece en la app.</li>
        </ol>
      </div>
      <div className="grid empty:hidden" aria-live="polite">
        {error && <Aviso titulo="No se pudo activar">{error}</Aviso>}
      </div>
      <CampoCodigo valor={codigo} onCambio={setCodigo} />
      <button type="submit" disabled={enviando} className="boton-primario w-full">
        {enviando ? 'Activando…' : 'Activar verificación'}
      </button>
    </form>
  )
}

function PasoCodigos({
  codigos,
  usuario,
  onListo,
}: {
  codigos: string[]
  usuario: UsuarioPublico
  onListo: () => void
}) {
  const [guardados, setGuardados] = useState(false)
  const [copiados, setCopiados] = useState(false)
  const texto = [
    `Códigos de recuperación · ${usuario.nombre_usuario}`,
    'Cada código sirve una sola vez para entrar sin el teléfono.',
    '',
    ...codigos,
  ].join('\n')

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiados(true)
    } catch {
      setCopiados(false)
    }
  }

  function descargar() {
    const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }))
    const enlace = document.createElement('a')
    enlace.href = url
    enlace.download = `codigos-recuperacion-${usuario.nombre_usuario}.txt`
    enlace.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="mt-6 grid gap-5">
      <ul className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-md bg-papel p-4 text-lg">
        {codigos.map((codigo) => (
          <li key={codigo} className="cifra select-all">
            {codigo}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={copiar} className="boton-secundario">
          {copiados ? 'Copiados' : 'Copiar códigos'}
        </button>
        <button type="button" onClick={descargar} className="boton-secundario">
          Descargar .txt
        </button>
      </div>
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={guardados}
          onChange={(e) => setGuardados(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-petroleo"
        />
        Guardé los códigos en un lugar seguro.
      </label>
      <button type="button" onClick={onListo} disabled={!guardados} className="boton-primario w-full">
        Terminar e iniciar sesión
      </button>
    </div>
  )
}
