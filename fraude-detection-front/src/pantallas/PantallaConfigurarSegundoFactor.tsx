import { useState, type ReactNode } from 'react'

import type { UsuarioPublico } from '../api'
import { MarcoCuenta } from '../componentes/MarcoCuenta'
import { PasosSegundoFactor, type Paso } from './cuenta/PasosSegundoFactor'

interface Props {
  usuario: UsuarioPublico
  /** Activarlo cierra todas las sesiones: se vuelve a ingresar, ya con código. */
  onActivado: () => void
  onCerrarSesion: () => Promise<void>
}

const TEXTOS: Record<Paso['tipo'], { titulo: string; explicacion?: ReactNode }> = {
  contrasena: {
    titulo: 'Active la verificación en dos pasos',
    explicacion:
      'Como administrador, confirmará cada ingreso con un código de su teléfono: aunque alguien consiga su contraseña, no podrá entrar. Tenga a mano una app como Google Authenticator, Microsoft Authenticator o Aegis.',
  },
  escanear: { titulo: 'Vincule su teléfono' },
  codigos: {
    titulo: 'Guarde estos códigos',
    explicacion: (
      <>
        Si pierde el teléfono, son la única forma de entrar. Se muestran <strong>solo esta vez</strong>: guárdelos en un
        gestor de contraseñas o imprímalos.
      </>
    ),
  },
}

/** Configuración obligatoria del doble factor para administradores. */
export function PantallaConfigurarSegundoFactor({ usuario, onActivado, onCerrarSesion }: Props) {
  const [paso, setPaso] = useState<Paso>({ tipo: 'contrasena' })
  // En el último paso la sesión ya no existe (el servidor la cerró): "Salir" solo vuelve al ingreso.
  const salir = paso.tipo === 'codigos' ? onActivado : () => void onCerrarSesion()

  return (
    <MarcoCuenta accion={{ texto: 'Salir', onClick: salir }} {...TEXTOS[paso.tipo]}>
      <PasosSegundoFactor usuario={usuario} paso={paso} onPaso={setPaso} onActivado={onActivado} />
    </MarcoCuenta>
  )
}
