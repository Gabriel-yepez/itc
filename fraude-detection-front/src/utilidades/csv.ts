import type { FormatoCsv } from '../api'
import type { SeparadorDecimal } from './montos'

/** Reconoce el formato de un extracto para no preguntárselo a quien lo sube. */

const LINEAS_MUESTRA = 200
const DELIMITADORES = [';', '\t', '|', ','] as const
export type Delimitador = (typeof DELIMITADORES)[number]

export interface MuestraCsv {
  codificacion: NonNullable<FormatoCsv['codificacion']>
  /** Encabezado y primeras filas con contenido. */
  lineas: string[]
  /** Filas de datos de todo el archivo (aproximado si hay saltos de línea entre comillas). */
  filas: number
}

export interface FormatoDetectado {
  delimitador: Delimitador
  separador_decimal: SeparadorDecimal
  formato_fecha: string
  /** Encabezado de la columna de montos, o null si no se reconoce ninguna. */
  columnaMonto: string | null
}

/** null si el archivo no es texto plano: un .xlsx renombrado o el «texto Unicode» (UTF-16) de Excel. */
export function leerMuestra(contenido: ArrayBuffer): MuestraCsv | null {
  const bytes = new Uint8Array(contenido)
  if (bytes.length === 0 || bytes.subarray(0, 4096).includes(0)) return null

  let texto: string
  let codificacion: MuestraCsv['codificacion'] = 'utf-8-sig'
  try {
    texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes) // también quita la marca BOM
  } catch {
    codificacion = 'latin-1'
    texto = new TextDecoder('windows-1252').decode(bytes)
  }

  const lineas: string[] = []
  let total = 0
  for (let inicio = 0; inicio < texto.length; ) {
    let fin = texto.indexOf('\n', inicio)
    if (fin === -1) fin = texto.length
    // Se cuenta sin crear una cadena por fila: el archivo puede tener cientos de miles.
    const vacia = fin === inicio || (fin === inicio + 1 && texto[inicio] === '\r')
    if (!vacia) {
      total++
      if (lineas.length < LINEAS_MUESTRA) lineas.push(texto.slice(inicio, fin).replace(/\r$/, ''))
    }
    inicio = fin + 1
  }
  return { codificacion, lineas, filas: Math.max(0, total - 1) }
}

export function dividirFila(linea: string, delimitador: string): string[] {
  const celdas: string[] = []
  let celda = ''
  let entreComillas = false
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i]
    if (entreComillas) {
      if (c !== '"') celda += c
      else if (linea[i + 1] === '"') celda += linea[++i]
      else entreComillas = false
    } else if (c === '"' && celda === '') entreComillas = true
    else if (c === delimitador) {
      celdas.push(celda.trim())
      celda = ''
    } else celda += c
  }
  return [...celdas, celda.trim()]
}

/** Separador decimal que delata un monto, o null si es ambiguo ("1.234") o no tiene. */
function decimalDe(texto: string): SeparadorDecimal | null {
  const valor = texto.replace(/^\D+/, '') // el punto de "Bs. 500" no es un separador
  const marcas = valor.match(/[.,]/g)
  if (!marcas) return null
  const ultima = marcas[marcas.length - 1] as SeparadorDecimal
  const otra: SeparadorDecimal = ultima === ',' ? '.' : ','
  if (marcas.includes(otra)) return ultima
  if (marcas.length > 1) return otra // "1.234.567": solo los miles se repiten
  return valor.length - valor.lastIndexOf(ultima) - 1 === 3 ? null : ultima
}

const FECHAS: [RegExp, string][] = [
  [/^\d{4}-\d{1,2}-\d{1,2}/, '%Y-%m-%d'],
  [/^\d{1,2}-\d{1,2}-\d{4}/, '%d-%m-%Y'],
]

/** `fijado` es lo que ya eligió el usuario: el resto se deduce a partir de ello. */
export function detectarFormato(
  lineas: readonly string[],
  fijado: { delimitador?: Delimitador; columnaMonto?: string } = {},
): FormatoDetectado {
  const [cabecera = '', ...datos] = lineas
  // Solo el encabezado: en los datos la coma puede ser decimal.
  const apariciones = DELIMITADORES.map((d) => dividirFila(cabecera, d).length)
  const delimitador = fijado.delimitador ?? DELIMITADORES[apariciones.indexOf(Math.max(...apariciones))]

  const columnas = dividirFila(cabecera, delimitador)
  const normales = columnas.map((c) => c.toLowerCase())
  const buscar = (prueba: (nombre: string) => boolean) => normales.findIndex(prueba)
  let indiceMonto = columnas.indexOf(fijado.columnaMonto ?? '')
  if (indiceMonto < 0) indiceMonto = buscar((c) => c === 'monto')
  if (indiceMonto < 0) indiceMonto = buscar((c) => /monto|importe|amount|valor/.test(c))
  const indiceFecha = buscar((c) => c === 'fecha')

  const filas = datos.map((linea) => dividirFila(linea, delimitador))
  const votos = filas.map((f) => decimalDe(f[indiceMonto] ?? ''))
  const comas = votos.filter((v) => v === ',').length
  const puntos = votos.filter((v) => v === '.').length
  const fecha = filas.map((f) => f[indiceFecha]).find(Boolean) ?? ''

  return {
    delimitador,
    separador_decimal: puntos > comas ? '.' : ',',
    formato_fecha: FECHAS.find(([patron]) => patron.test(fecha))?.[1] ?? '%d/%m/%Y',
    columnaMonto: indiceMonto < 0 ? null : columnas[indiceMonto],
  }
}

/** Archivo elegido junto con lo que se reconoció de él (y lo que el usuario haya corregido). */
export interface ArchivoCsv {
  archivo: File
  muestra: MuestraCsv
  delimitador: Delimitador
  separadorDecimal: SeparadorDecimal
  formatoFecha: string
  /** Encabezado de la columna de montos; vacío si falta elegirla. */
  columnaMonto: string
  omitirInvalidas: boolean
}

const CAMPOS = ['id', 'monto', 'moneda', 'fecha', 'canal', 'tipo', 'cuenta', 'tasa_bcv'] as const

export function formatoDe(csv: ArchivoCsv): FormatoCsv {
  return {
    delimitador: csv.delimitador,
    separador_decimal: csv.separadorDecimal,
    formato_fecha: csv.formatoFecha,
    codificacion: csv.muestra.codificacion,
    omitir_filas_invalidas: csv.omitirInvalidas,
    // La API reemplaza el mapa completo: van también las columnas con su nombre de siempre.
    columnas: { ...Object.fromEntries(CAMPOS.map((c) => [c, c])), monto: csv.columnaMonto },
  }
}
