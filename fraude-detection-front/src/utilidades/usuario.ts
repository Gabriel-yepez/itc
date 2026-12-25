import type { Rol, UsuarioPublico } from '../api'

export const ROL: Record<Rol, string> = { admin: 'Administrador', analista: 'Analista' }

type ConNombre = Pick<UsuarioPublico, 'nombre' | 'nombre_usuario'>

/** Cómo quiere que se le llame o, si no lo dijo, el usuario con el que ingresa. */
export const nombreVisible = ({ nombre, nombre_usuario }: ConNombre): string => nombre || nombre_usuario

/** Primera letra (o número) para el círculo: `_ana` -> «A». */
export function inicialDe(usuario: ConNombre): string {
  const [inicial] = nombreVisible(usuario).match(/[\p{L}\p{N}]/u) ?? ['?']
  return inicial.toLocaleUpperCase('es')
}
