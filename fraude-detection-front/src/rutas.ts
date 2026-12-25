import type { EstadoSesion } from './sesion/useSesion'

export const RUTAS = {
  inicio: '/',
  login: '/login',
  verificacion: '/login/verificacion',
  contrasena: '/cuenta/contrasena',
  segundoFactor: '/cuenta/segundo-factor',
  /** Métricas de los análisis; se llega desde el logotipo. */
  panel: '/dashboard',
  /** Archivo de análisis; de ella cuelgan las demás: `/analisis/:id`. */
  analisis: '/analisis',
  nuevo: '/analisis/nuevo',
  /** Resultado que se pidió no guardar: solo existe en memoria. */
  sinGuardar: '/analisis/sin-guardar',
  auditoria: '/auditoria',
  /** La propia cuenta. Cambiar la contraseña o el doble factor aquí es voluntario. */
  perfil: '/perfil',
} as const

/** Pantallas que solo existen mientras se ingresa; con la sesión lista llevan a la app. */
const PASOS_INGRESO: readonly string[] = [RUTAS.login, RUTAS.verificacion, RUTAS.contrasena, RUTAS.segundoFactor]

export interface Ubicacion {
  pathname: string
  search: string
  state: unknown
}

export interface Redireccion {
  a: string
  /** Página a la que se quería entrar: viaja en el estado del historial hasta terminar el ingreso. */
  desde?: string
}

export const rutaAnalisis = (id: number) => `${RUTAS.analisis}/${id}`

/** Id de `/analisis/:id`, o null si no puede ser uno (el máximo es el entero de PostgreSQL). */
export function idAnalisis(texto: string): number | null {
  const id = /^[1-9]\d{0,9}$/.test(texto) ? Number(texto) : null
  return id !== null && id <= 2_147_483_647 ? id : null
}

/** El router no distingue mayúsculas ni la barra final: aquí tampoco, o se podría evitar una regla. */
function normalizar(pathname: string): string {
  return pathname.toLowerCase().replace(/\/+$/, '') || RUTAS.inicio
}

/** Solo rutas de este sitio: `//otro.com` y `/\otro.com` son direcciones externas para el navegador. */
function rutaInterna(valor: unknown): string | undefined {
  return typeof valor === 'string' && /^\/(?![/\\])/.test(valor) ? valor : undefined
}

function leerDesde(state: unknown): string | undefined {
  return typeof state === 'object' && state !== null && 'desde' in state ? rutaInterna(state.desde) : undefined
}

/** Paso que falta para usar la app, en el mismo orden que exige la API. */
function pasoPendiente(estado: EstadoSesion): string | null {
  switch (estado.fase) {
    case 'verificando':
      return null
    case 'anonima':
      return RUTAS.login
    case 'segundo_factor':
      return RUTAS.verificacion
    case 'activa':
      if (estado.usuario.debe_cambiar_contrasena) return RUTAS.contrasena
      return estado.usuario.debe_configurar_segundo_factor ? RUTAS.segundoFactor : null
  }
}

/**
 * Única regla de acceso de la interfaz: a dónde enviar al usuario si la URL no corresponde a su
 * sesión, o null si puede quedarse. Es comodidad, no seguridad: los datos los protege la API.
 */
export function redireccion(estado: EstadoSesion, { pathname, search, state }: Ubicacion): Redireccion | null {
  if (estado.fase === 'verificando') return null
  const ruta = normalizar(pathname)
  const ingresando = PASOS_INGRESO.includes(ruta)
  const paso = pasoPendiente(estado)

  if (paso) {
    if (ruta === paso) return null
    // Quien cierra la sesión no deja su página al siguiente que ingrese en el mismo equipo.
    const salida = estado.fase === 'anonima' && estado.salida
    const desde = salida ? undefined : ingresando ? leerDesde(state) : rutaInterna(pathname + search)
    return { a: paso, desde }
  }
  if (ingresando || ruta === RUTAS.inicio) return { a: leerDesde(state) ?? RUTAS.nuevo }
  if (ruta === RUTAS.auditoria && estado.fase === 'activa' && estado.usuario.rol !== 'admin') {
    return { a: RUTAS.analisis }
  }
  return null
}

const TITULOS: Record<string, string> = {
  [RUTAS.inicio]: 'Detección de fraude',
  [RUTAS.login]: 'Iniciar sesión',
  [RUTAS.verificacion]: 'Verificación en dos pasos',
  [RUTAS.contrasena]: 'Cambiar contraseña',
  [RUTAS.segundoFactor]: 'Configurar verificación en dos pasos',
  [RUTAS.panel]: 'Panel',
  [RUTAS.analisis]: 'Historial',
  [RUTAS.nuevo]: 'Nuevo análisis',
  [RUTAS.sinGuardar]: 'Análisis sin guardar',
  [RUTAS.auditoria]: 'Seguridad',
  [RUTAS.perfil]: 'Mi perfil',
}

/** Título de la pestaña: distingue las entradas del historial y los marcadores. */
export function tituloDe(pathname: string): string {
  const ruta = normalizar(pathname)
  const id = ruta.startsWith(`${RUTAS.analisis}/`) ? idAnalisis(ruta.slice(RUTAS.analisis.length + 1)) : null
  return `${id !== null ? `Análisis N.º ${id}` : (TITULOS[ruta] ?? 'Página no encontrada')} · Auditoría`
}
