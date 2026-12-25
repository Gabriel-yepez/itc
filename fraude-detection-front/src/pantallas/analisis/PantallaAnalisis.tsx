import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation, useMatch, useNavigate, useNavigationType } from 'react-router'

import {
  api,
  ErrorApi,
  normalizarError,
  type Analisis,
  type PerfilDeteccion,
  type UsuarioPublico,
} from '../../api'
import { Marca } from '../../componentes/Marca'
import { MenuUsuario } from '../../componentes/MenuUsuario'
import { rutaAnalisis, RUTAS } from '../../rutas'
import { Auditoria } from './Auditoria'
import { DetalleAnalisis } from './DetalleAnalisis'
import { Expediente } from './Expediente'
import { FormularioAnalisis, type Pedido } from './FormularioAnalisis'
import { Historial } from './Historial'
import { NoEncontrada } from './NoEncontrada'
import { Panel } from './Panel'

interface Props {
  usuario: UsuarioPublico
  onCerrarSesion: () => Promise<void>
  /** Página de la propia cuenta. */
  perfil: ReactNode
}

/** Un análisis que terminó mientras el usuario estaba en otra página. */
interface Novedad {
  mensaje: string
  enlace: string
  ruta: string
}

/** Armazón de la app con la sesión lista: cabecera, navegación y la página de la URL. */
export function PantallaAnalisis({ usuario, onCerrarSesion, perfil }: Props) {
  const [perfiles, setPerfiles] = useState<PerfilDeteccion[]>([])
  const [errorPerfiles, setErrorPerfiles] = useState<ErrorApi | null>(null)
  /** Último análisis ejecutado: evita volver a pedirlo, y si no se guardó es su única copia. */
  const [resultado, setResultado] = useState<Analisis | null>(null)
  const [enCurso, setEnCurso] = useState<string | null>(null)
  const [errorAnalisis, setErrorAnalisis] = useState<ErrorApi | null>(null)
  const [novedad, setNovedad] = useState<Novedad | null>(null)
  const control = useRef<AbortController | null>(null)

  const { pathname } = useLocation()
  const navegar = useNavigate()
  const tipoNavegacion = useNavigationType()
  const enNuevo = useMatch(RUTAS.nuevo) !== null
  if (novedad?.ruta === pathname) setNovedad(null) // ya la vio

  // Al terminar un análisis importa dónde está el usuario en ese momento, no al enviarlo.
  const sigueEnNuevo = useRef(enNuevo)
  useEffect(() => {
    sigueEnNuevo.current = enNuevo
  }, [enNuevo])

  // Con atrás/adelante el navegador ya restaura la posición.
  useEffect(() => {
    if (tipoNavegacion !== 'POP') window.scrollTo({ top: 0 })
  }, [pathname, tipoNavegacion])

  const cargarPerfiles = useCallback((signal?: AbortSignal) => {
    api.perfiles
      .listar(signal)
      .then((lista) => {
        setPerfiles(lista)
        setErrorPerfiles(null)
      })
      .catch((e: unknown) => {
        const causa = normalizarError(e)
        if (causa.tipo !== 'cancelada') setErrorPerfiles(causa)
      })
  }, [])

  useEffect(() => {
    const inicial = new AbortController()
    cargarPerfiles(inicial.signal)
    return () => {
      inicial.abort()
      control.current?.abort()
    }
  }, [cargarPerfiles])

  async function ejecutar(pedido: Pedido) {
    control.current?.abort()
    const actual = new AbortController()
    control.current = actual
    setEnCurso(pedido.etiqueta)
    setErrorAnalisis(null)
    setNovedad(null)
    try {
      const nuevo =
        pedido.tipo === 'csv'
          ? await api.analisis.analizarCsv(pedido.archivo, pedido.opciones, actual.signal)
          : await api.analisis.analizar(pedido.solicitud, actual.signal)
      setResultado(nuevo)
      const ruta = nuevo.id !== null ? rutaAnalisis(nuevo.id) : RUTAS.sinGuardar
      // A quien se fue a otra página no se le saca de ella: se le avisa.
      if (sigueEnNuevo.current) navegar(ruta)
      else setNovedad({ mensaje: 'Su análisis está listo.', enlace: 'Ver resultado', ruta })
    } catch (e) {
      const causa = normalizarError(e)
      if (causa.tipo === 'cancelada') return
      setErrorAnalisis(causa)
      if (!sigueEnNuevo.current) {
        setNovedad({ mensaje: 'El análisis no se completó.', enlace: 'Ver qué pasó', ruta: RUTAS.nuevo })
      }
    } finally {
      if (control.current === actual) {
        control.current = null
        setEnCurso(null)
      }
    }
  }

  function cancelar() {
    control.current?.abort()
  }

  async function salir() {
    control.current?.abort()
    await onCerrarSesion()
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-linea bg-hoja">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center px-4 sm:h-16 sm:flex-nowrap sm:gap-x-5 sm:px-6 md:gap-x-8 lg:px-8">
          <Link to={RUTAS.panel} className="flex min-h-14 items-center" aria-label="Auditoría, ir al panel">
            <Marca />
          </Link>
          <div className="ml-auto sm:order-last">
            <MenuUsuario usuario={usuario} onCerrarSesion={salir} />
          </div>
          <nav aria-label="Principal" className="-mx-2 flex w-[calc(100%+1rem)] sm:mx-0 sm:w-auto sm:self-stretch md:gap-1">
            <Seccion a={RUTAS.panel}>Panel</Seccion>
            <Seccion a={RUTAS.nuevo}>Nuevo análisis</Seccion>
            <Seccion a={RUTAS.analisis} activa={pathname.startsWith(RUTAS.analisis) && !enNuevo}>
              Historial
            </Seccion>
            {usuario.rol === 'admin' && <Seccion a={RUTAS.auditoria}>Seguridad</Seccion>}
          </nav>
        </div>
        {!enNuevo && (enCurso || novedad) && (
          <div role="status" className="bg-petroleo text-hoja">
            <div className="mx-auto flex min-h-11 max-w-6xl flex-wrap items-center gap-x-4 px-4 py-2 text-sm sm:px-6 lg:px-8">
              {enCurso ? (
                <>
                  <span className="min-w-0 truncate">{enCurso}</span>
                  <button type="button" onClick={cancelar} className="font-medium underline underline-offset-4">
                    Cancelar
                  </button>
                </>
              ) : (
                novedad && (
                  <>
                    <span>{novedad.mensaje}</span>
                    <Link to={novedad.ruta} className="font-medium underline underline-offset-4">
                      {novedad.enlace}
                    </Link>
                  </>
                )
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
        {/* Se oculta en vez de desmontarse: así no se pierde lo escrito al visitar otra página. */}
        <div hidden={!enNuevo}>
          <FormularioAnalisis
            perfiles={perfiles}
            errorPerfiles={errorPerfiles}
            onReintentarPerfiles={() => cargarPerfiles()}
            enCurso={enCurso}
            errorEnvio={errorAnalisis}
            onEnviar={ejecutar}
            onCancelar={cancelar}
          />
        </div>
        <Routes>
          <Route path={RUTAS.panel} element={<Panel usuario={usuario} />} />
          <Route path={RUTAS.nuevo} element={null} />
          <Route path={RUTAS.analisis} element={<Historial />} />
          <Route
            path={RUTAS.sinGuardar}
            element={
              resultado?.id === null ? (
                <Expediente key={resultado.creado_en} analisis={resultado} perfiles={perfiles} />
              ) : (
                <Navigate to={RUTAS.analisis} replace />
              )
            }
          />
          <Route
            path={`${RUTAS.analisis}/:id`}
            element={<DetalleAnalisis perfiles={perfiles} precargado={resultado} />}
          />
          <Route path={RUTAS.auditoria} element={<Auditoria />} />
          <Route path={RUTAS.perfil} element={perfil} />
          <Route path="*" element={<NoEncontrada />} />
        </Routes>
      </main>
    </div>
  )
}

function Seccion({ a, activa, children }: { a: string; activa?: boolean; children: string }) {
  return (
    <NavLink
      to={a}
      end
      aria-current={activa ? 'page' : undefined}
      className={({ isActive }) =>
        `flex min-h-11 grow items-center justify-center border-b-[3px] px-1.5 pt-0.5 text-sm whitespace-nowrap transition-colors max-[319px]:px-1 max-[319px]:text-xs min-[400px]:text-[0.95rem] sm:grow-0 sm:px-2.5 ${
          (activa ?? isActive)
            ? 'border-petroleo font-semibold text-petroleo'
            : 'border-transparent text-tinta-media hover:text-petroleo'
        }`
      }
    >
      {children}
    </NavLink>
  )
}
