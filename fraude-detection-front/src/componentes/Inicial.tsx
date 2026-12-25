import type { UsuarioPublico } from '../api'
import { inicialDe } from '../utilidades/usuario'

/** Círculo con la inicial. Es decorativo: el nombre siempre va escrito al lado o en la etiqueta. */
export function Inicial({ usuario, className }: { usuario: UsuarioPublico; className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center rounded-full bg-petroleo font-semibold text-hoja ${className}`}
    >
      {inicialDe(usuario)}
    </span>
  )
}
