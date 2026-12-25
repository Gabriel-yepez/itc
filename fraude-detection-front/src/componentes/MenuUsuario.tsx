import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'

import type { UsuarioPublico } from '../api'
import { RUTAS } from '../rutas'
import { nombreVisible, ROL } from '../utilidades/usuario'
import { Inicial } from './Inicial'

interface Props {
  usuario: UsuarioPublico
  onCerrarSesion: () => Promise<void>
}

const OPCION = 'flex min-h-11 w-full items-center px-4 text-left hover:bg-papel focus-visible:-outline-offset-2'

/** Botón con la inicial del usuario; abre el acceso a su perfil y el cierre de sesión. */
export function MenuUsuario({ usuario, onCerrarSesion }: Props) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const [cerrando, setCerrando] = useState(false)
  const contenedor = useRef<HTMLDivElement>(null)
  const boton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!abierto) return
    function alPulsar(evento: PointerEvent) {
      if (!contenedor.current?.contains(evento.target as Node)) setAbierto(false)
    }
    function alTeclear(evento: KeyboardEvent) {
      if (evento.key !== 'Escape') return
      setAbierto(false)
      boton.current?.focus()
    }
    document.addEventListener('pointerdown', alPulsar)
    document.addEventListener('keydown', alTeclear)
    return () => {
      document.removeEventListener('pointerdown', alPulsar)
      document.removeEventListener('keydown', alTeclear)
    }
  }, [abierto])

  async function salir() {
    setCerrando(true)
    await onCerrarSesion()
  }

  return (
    <div
      ref={contenedor}
      className="relative"
      // Al salir con el tabulador se cierra; un clic en una zona sin foco lo resuelve `alPulsar`.
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setAbierto(false)
      }}
    >
      <button
        ref={boton}
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        aria-controls={id}
        aria-label={`Su cuenta, ${nombreVisible(usuario)}`}
        className="group grid size-11 place-items-center rounded-full"
      >
        <Inicial
          usuario={usuario}
          className={`size-9 ring-offset-2 ring-offset-hoja transition-shadow group-hover:ring-2 group-hover:ring-petroleo/40 ${
            abierto ? 'ring-2 ring-petroleo' : ''
          }`}
        />
      </button>
      <div
        id={id}
        hidden={!abierto}
        className="absolute top-full right-0 mt-1 w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-linea bg-hoja shadow-lg shadow-tinta/10"
      >
        <div className="border-b border-linea px-4 py-3">
          <p className="font-semibold break-words">{nombreVisible(usuario)}</p>
          <p className="text-sm text-tinta-suave">{ROL[usuario.rol]}</p>
        </div>
        <ul className="py-1">
          <li>
            <Link to={RUTAS.perfil} onClick={() => setAbierto(false)} className={OPCION}>
              Ver perfil
            </Link>
          </li>
          <li>
            <button type="button" onClick={salir} disabled={cerrando} className={OPCION}>
              {cerrando ? 'Cerrando…' : 'Cerrar sesión'}
            </button>
          </li>
        </ul>
      </div>
    </div>
  )
}
