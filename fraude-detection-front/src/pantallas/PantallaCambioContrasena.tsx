import type { UsuarioPublico } from '../api'
import { MarcoCuenta } from '../componentes/MarcoCuenta'
import { nombreVisible } from '../utilidades/usuario'
import { FormularioContrasena } from './cuenta/FormularioContrasena'

interface Props {
  usuario: UsuarioPublico
  /** El cambio cierra todas las sesiones: hay que volver a ingresar con la contraseña nueva. */
  onCambiada: () => void
  onCerrarSesion: () => Promise<void>
}

/**
 * Primer ingreso con una contraseña asignada por otra persona (administrador inicial o alta
 * hecha por un administrador): la API no permite nada más hasta reemplazarla.
 */
export function PantallaCambioContrasena({ usuario, onCambiada, onCerrarSesion }: Props) {
  return (
    <MarcoCuenta
      accion={{ texto: 'Salir', onClick: () => void onCerrarSesion() }}
      titulo="Elija su contraseña"
      explicacion={
        <>
          Hola, {nombreVisible(usuario)}. La contraseña que le asignaron es temporal: reemplácela por una propia para
          continuar.
        </>
      }
    >
      <FormularioContrasena onCambiada={onCambiada} />
    </MarcoCuenta>
  )
}
