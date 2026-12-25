import { useId, useState, type FormEvent, type ReactNode } from 'react'

import { api, ErrorApi, type UsuarioPublico } from '../../api'
import { Aviso } from '../../componentes/Aviso'
import { CampoCodigo } from '../../componentes/CampoCodigo'
import { CampoContrasena } from '../../componentes/CampoContrasena'
import { Dialogo } from '../../componentes/Dialogo'
import { Inicial } from '../../componentes/Inicial'
import { fecha } from '../../utilidades/formato'
import { nombreVisible, ROL } from '../../utilidades/usuario'
import { FormularioContrasena } from './FormularioContrasena'
import { PasosSegundoFactor, type Paso } from './PasosSegundoFactor'

interface Props {
  usuario: UsuarioPublico
  onActualizado: (usuario: UsuarioPublico) => void
  /** Estos tres cierran todas las sesiones: se vuelve al ingreso. */
  onContrasenaCambiada: () => void
  onSegundoFactorActivado: () => void
  onSegundoFactorDesactivado: () => void
}

type Ventana = 'contrasena' | 'activar' | 'desactivar'

/** La propia cuenta: lo que cada quien puede ver y cambiar de sí mismo. */
export function Perfil({
  usuario,
  onActualizado,
  onContrasenaCambiada,
  onSegundoFactorActivado,
  onSegundoFactorDesactivado,
}: Props) {
  const [ventana, setVentana] = useState<Ventana | null>(null)
  const cerrar = () => setVentana(null)
  const { segundo_factor_activo: activo, segundo_factor_obligatorio: obligatorio } = usuario

  return (
    <section className="mx-auto max-w-3xl">
      <div className="flex items-center gap-4 sm:gap-5">
        <Inicial usuario={usuario} className="size-16 text-2xl sm:size-20 sm:text-3xl" />
        <div className="min-w-0">
          <h1 className="titulo text-2xl leading-tight break-words sm:text-4xl">{nombreVisible(usuario)}</h1>
          <p className="mt-1 text-tinta-media">
            {ROL[usuario.rol]}. Cuenta creada el {fecha(usuario.creado_en)}.
          </p>
        </div>
      </div>

      <div className="hoja mt-8 divide-y divide-linea">
        <Apartado titulo="Sus datos">
          <FormularioNombre usuario={usuario} onActualizado={onActualizado} />
        </Apartado>

        <Apartado titulo="Contraseña">
          <p className="text-tinta-media">Al cambiarla se cierra su sesión en todos los equipos.</p>
          <button type="button" onClick={() => setVentana('contrasena')} className="boton-secundario mt-4">
            Cambiar contraseña
          </button>
        </Apartado>

        <Apartado titulo="Verificación en dos pasos">
          <p className={`font-medium ${activo ? 'text-riesgo-bajo' : 'text-riesgo-medio'}`}>
            {activo ? 'Activada' : 'Desactivada'}
          </p>
          <p className="mt-1 text-tinta-media">
            {activo
              ? 'Al ingresar se le pide, además de la contraseña, un código de su teléfono.'
              : 'Actívela para que nadie pueda entrar solo con su contraseña: se pedirá también un código de su teléfono.'}
          </p>
          {activo && obligatorio && (
            <p className="mt-2 text-sm text-tinta-suave">
              Es obligatoria para los administradores. Si cambia de teléfono o pierde sus códigos, otro administrador
              puede restablecerla.
            </p>
          )}
          {!activo && (
            <button type="button" onClick={() => setVentana('activar')} className="boton-primario mt-4">
              Activar
            </button>
          )}
          {activo && !obligatorio && (
            <button type="button" onClick={() => setVentana('desactivar')} className="boton-secundario mt-4">
              Desactivar
            </button>
          )}
        </Apartado>
      </div>

      {ventana === 'contrasena' && (
        <Dialogo titulo="Cambiar contraseña" onCerrar={cerrar}>
          <FormularioContrasena onCambiada={onContrasenaCambiada} />
        </Dialogo>
      )}
      {ventana === 'activar' && (
        <VentanaActivar usuario={usuario} onCerrar={cerrar} onActivado={onSegundoFactorActivado} />
      )}
      {ventana === 'desactivar' && <VentanaDesactivar onCerrar={cerrar} onDesactivado={onSegundoFactorDesactivado} />}
    </section>
  )
}

function Apartado({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-3 p-5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:p-8">
      <h2 className="titulo text-lg leading-snug">{titulo}</h2>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function FormularioNombre({ usuario, onActualizado }: Pick<Props, 'usuario' | 'onActualizado'>) {
  const id = useId()
  const [nombre, setNombre] = useState(usuario.nombre)
  const [enviando, setEnviando] = useState(false)
  const [guardado, setGuardado] = useState(false)
  const [error, setError] = useState<ErrorApi | null>(null)
  const sinCambios = nombre.trim() === usuario.nombre

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando || sinCambios) return
    setEnviando(true)
    setError(null)
    try {
      const actualizado = await api.auth.actualizarPerfil(nombre)
      onActualizado(actualizado)
      setNombre(actualizado.nombre)
      setGuardado(true)
    } catch (causa) {
      setError(causa instanceof ErrorApi ? causa : null)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="grid gap-5">
      {error && (
        <Aviso titulo="No se pudo guardar" validaciones={error.validaciones}>
          {error.message}
        </Aviso>
      )}
      <div>
        <label htmlFor={id} className="etiqueta">
          Nombre
        </label>
        <input
          id={id}
          autoComplete="name"
          maxLength={80}
          placeholder={usuario.nombre_usuario}
          aria-describedby={`${id}-ayuda`}
          value={nombre}
          onChange={(e) => {
            setNombre(e.target.value)
            setGuardado(false)
          }}
          className="control"
        />
        <p id={`${id}-ayuda`} className="mt-1.5 text-sm text-tinta-suave">
          Así aparecerá en su menú. Para ingresar siga usando <strong className="text-tinta">{usuario.nombre_usuario}</strong>.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={enviando || sinCambios} className="boton-primario">
          {enviando ? 'Guardando…' : 'Guardar nombre'}
        </button>
        <span role="status" className="text-sm font-medium text-riesgo-bajo">
          {guardado && 'Nombre guardado.'}
        </span>
      </div>
    </form>
  )
}

const TEXTOS_ACTIVAR: Record<Paso['tipo'], { titulo: string; explicacion?: ReactNode }> = {
  contrasena: {
    titulo: 'Activar la verificación en dos pasos',
    explicacion:
      'Necesita una app como Google Authenticator, Microsoft Authenticator o Aegis en su teléfono. Al terminar se cerrará su sesión en todos los equipos.',
  },
  escanear: { titulo: 'Vincule su teléfono' },
  codigos: {
    titulo: 'Guarde estos códigos',
    explicacion: (
      <>
        La verificación ya está activa. Si pierde el teléfono, estos códigos le permiten entrar. Se muestran{' '}
        <strong>solo esta vez</strong>.
      </>
    ),
  },
}

function VentanaActivar({
  usuario,
  onCerrar,
  onActivado,
}: {
  usuario: UsuarioPublico
  onCerrar: () => void
  onActivado: () => void
}) {
  const [paso, setPaso] = useState<Paso>({ tipo: 'contrasena' })
  return (
    <Dialogo {...TEXTOS_ACTIVAR[paso.tipo]} onCerrar={paso.tipo === 'codigos' ? undefined : onCerrar}>
      <PasosSegundoFactor usuario={usuario} paso={paso} onPaso={setPaso} onActivado={onActivado} />
    </Dialogo>
  )
}

function VentanaDesactivar({ onCerrar, onDesactivado }: { onCerrar: () => void; onDesactivado: () => void }) {
  const [contrasena, setContrasena] = useState('')
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enviando) return
    if (!contrasena || codigo.length !== 6) {
      setError('Escriba su contraseña y el código de 6 dígitos que muestra la app.')
      return
    }
    setEnviando(true)
    setError(null)
    try {
      await api.auth.desactivarSegundoFactor(contrasena, codigo)
      onDesactivado()
    } catch (causa) {
      setError(causa instanceof ErrorApi ? causa.message : 'No fue posible desactivar la verificación.')
      setCodigo('')
      setEnviando(false)
    }
  }

  return (
    <Dialogo
      titulo="Desactivar la verificación en dos pasos"
      explicacion="Quien consiga su contraseña podrá entrar sin su teléfono. Al confirmar se cerrará su sesión en todos los equipos."
      onCerrar={onCerrar}
    >
      <form onSubmit={enviar} noValidate className="mt-6 grid gap-5">
        <div className="grid empty:hidden" aria-live="polite">
          {error && <Aviso titulo="No se pudo desactivar">{error}</Aviso>}
        </div>
        <CampoContrasena
          etiqueta="Confirme su contraseña"
          autoComplete="current-password"
          valor={contrasena}
          onCambio={setContrasena}
        />
        <CampoCodigo valor={codigo} onCambio={setCodigo} />
        <button type="submit" disabled={enviando} className="boton-primario w-full">
          {enviando ? 'Desactivando…' : 'Desactivar verificación'}
        </button>
      </form>
    </Dialogo>
  )
}
