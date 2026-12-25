import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router'

import { PantallaAnalisis } from './pantallas/analisis/PantallaAnalisis'
import { Perfil } from './pantallas/cuenta/Perfil'
import { PantallaCambioContrasena } from './pantallas/PantallaCambioContrasena'
import { PantallaCarga } from './pantallas/PantallaCarga'
import { PantallaConfigurarSegundoFactor } from './pantallas/PantallaConfigurarSegundoFactor'
import { PantallaLogin } from './pantallas/PantallaLogin'
import { PantallaSegundoFactor } from './pantallas/PantallaSegundoFactor'
import { redireccion, tituloDe } from './rutas'
import { useSesion } from './sesion/useSesion'

export default function App() {
  const {
    estado,
    iniciarSesion,
    verificarSegundoFactor,
    reiniciarIngreso,
    cerrarSesion,
    contrasenaCambiada,
    segundoFactorActivado,
    segundoFactorDesactivado,
    perfilActualizado,
  } = useSesion()

  const ubicacion = useLocation()
  const destino = redireccion(estado, ubicacion)

  useEffect(() => {
    document.title = tituloDe(ubicacion.pathname)
  }, [ubicacion.pathname])

  // Se reemplaza la entrada del historial: «atrás» no debe volver a una página que redirige.
  if (destino) return <Navigate to={destino.a} replace state={destino.desde ? { desde: destino.desde } : null} />

  // La URL ya corresponde a la sesión; dentro de la app las rutas siguen en PantallaAnalisis.
  switch (estado.fase) {
    case 'verificando':
      return <PantallaCarga />
    case 'anonima':
      return <PantallaLogin aviso={estado.aviso} onIniciarSesion={iniciarSesion} />
    case 'segundo_factor':
      return <PantallaSegundoFactor onVerificar={verificarSegundoFactor} onVolver={() => reiniciarIngreso()} />
    case 'activa':
      // Mismo orden que exige la API: primero la contraseña propia, luego el doble factor.
      if (estado.usuario.debe_cambiar_contrasena) {
        return (
          <PantallaCambioContrasena
            usuario={estado.usuario}
            onCambiada={contrasenaCambiada}
            onCerrarSesion={cerrarSesion}
          />
        )
      }
      if (estado.usuario.debe_configurar_segundo_factor) {
        return (
          <PantallaConfigurarSegundoFactor
            usuario={estado.usuario}
            onActivado={segundoFactorActivado}
            onCerrarSesion={cerrarSesion}
          />
        )
      }
      return (
        <PantallaAnalisis
          usuario={estado.usuario}
          onCerrarSesion={cerrarSesion}
          perfil={
            <Perfil
              usuario={estado.usuario}
              onActualizado={perfilActualizado}
              onContrasenaCambiada={contrasenaCambiada}
              onSegundoFactorActivado={segundoFactorActivado}
              onSegundoFactorDesactivado={segundoFactorDesactivado}
            />
          }
        />
      )
  }
}
