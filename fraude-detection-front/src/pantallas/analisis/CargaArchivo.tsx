import { useState, type DragEvent } from 'react'

import { Aviso } from '../../componentes/Aviso'
import { Casilla, Lista } from '../../componentes/Campos'
import { detectarFormato, dividirFila, leerMuestra, type ArchivoCsv, type Delimitador, type FormatoDetectado } from '../../utilidades/csv'
import { decimal, entero, tamanoArchivo } from '../../utilidades/formato'
import { normalizarMonto, type SeparadorDecimal } from '../../utilidades/montos'

const NOMBRE_DELIMITADOR: Record<Delimitador, string> = {
  ';': 'Punto y coma ( ; )',
  ',': 'Coma ( , )',
  '\t': 'Tabulador',
  '|': 'Barra ( | )',
}
const NOMBRE_FECHA: Record<string, string> = {
  '%d/%m/%Y': '31/12/2024',
  '%d-%m-%Y': '31-12-2024',
  '%Y-%m-%d': '2024-12-31',
}
const FILAS_VISIBLES = 4

const comoSeLee = (f: FormatoDetectado) => ({
  delimitador: f.delimitador,
  separadorDecimal: f.separador_decimal,
  formatoFecha: f.formato_fecha,
  columnaMonto: f.columnaMonto ?? '',
})

/** El monto ya interpretado: enseñar el texto original ocultaría un separador decimal equivocado. */
function MontoLeido({ texto, separador }: { texto: string; separador: SeparadorDecimal }) {
  const leido = normalizarMonto(texto, separador)
  if (leido === null) return <span className="text-riesgo-critico">{texto || 'vacío'}</span>
  return decimal(Number(leido), 2)
}

interface Props {
  maxMb: number
  maxFilas: number
  valor: ArchivoCsv | null
  onCambio: (valor: ArchivoCsv | null) => void
}

export function CargaArchivo({ maxMb, maxFilas, valor, onCambio }: Props) {
  const [arrastrando, setArrastrando] = useState(false)
  const [leyendo, setLeyendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function elegir(archivo: File | undefined) {
    if (!archivo || leyendo) return
    setError(null)
    if (/\.(xlsx?|xlsm|ods)$/i.test(archivo.name)) {
      setError('Ese es un libro de Excel. Ábralo, elija Guardar como «CSV UTF-8» y suba el archivo .csv.')
      return
    }
    if (!/\.(csv|txt)$/i.test(archivo.name)) {
      setError('Elija un archivo .csv o .txt.')
      return
    }
    if (archivo.size > maxMb * 1024 * 1024) {
      setError(`El archivo pesa ${tamanoArchivo(archivo.size)} y el máximo es ${maxMb} MB. Divídalo por períodos.`)
      return
    }
    setLeyendo(true)
    try {
      const muestra = leerMuestra(await archivo.arrayBuffer())
      if (!muestra || muestra.filas === 0) {
        setError(
          muestra
            ? 'El archivo no tiene operaciones debajo de la fila de encabezados.'
            : 'El archivo está vacío o no es un CSV de texto. En Excel, guárdelo como «CSV UTF-8».',
        )
        return
      }
      if (muestra.filas > maxFilas) {
        setError(`El archivo tiene ${entero(muestra.filas)} operaciones y el máximo es ${entero(maxFilas)}. Divídalo por períodos.`)
        return
      }
      onCambio({ archivo, muestra, omitirInvalidas: false, ...comoSeLee(detectarFormato(muestra.lineas)) })
    } catch {
      setError('No se pudo leer el archivo. Compruebe que no esté abierto en otro programa e intente de nuevo.')
    } finally {
      setLeyendo(false)
    }
  }

  function soltar(evento: DragEvent<HTMLLabelElement>) {
    evento.preventDefault()
    setArrastrando(false)
    void elegir(evento.dataTransfer.files[0])
  }

  const entrada = (
    <input
      type="file"
      accept=".csv,.txt,text/csv,text/plain"
      className="sr-only"
      onChange={(e) => {
        void elegir(e.target.files?.[0])
        e.target.value = '' // permite volver a elegir el mismo archivo tras corregirlo
      }}
    />
  )
  const arrastre = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault()
      setArrastrando(true)
    },
    onDragLeave: () => setArrastrando(false),
    onDrop: soltar,
  }

  const aviso = (
    <div className="grid empty:hidden" aria-live="polite">
      {error && <Aviso titulo="No se pudo usar ese archivo">{error}</Aviso>}
    </div>
  )

  if (!valor) {
    return (
      <div className="grid grid-cols-1 gap-4">
        <label
          {...arrastre}
          className={`grid min-h-56 cursor-pointer place-content-center justify-items-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-petroleo ${
            arrastrando ? 'border-petroleo bg-petroleo/8' : 'border-linea-fuerte bg-papel/50 hover:border-petroleo hover:bg-petroleo/5'
          }`}
        >
          {entrada}
          <svg viewBox="0 0 32 32" className="size-9 fill-none stroke-petroleo" aria-hidden="true">
            <path d="M16 21V6m0 0-6 6m6-6 6 6M5 20v4a3 3 0 0 0 3 3h16a3 3 0 0 0 3-3v-4" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="titulo mt-3 text-xl">{leyendo ? 'Leyendo el archivo…' : 'Elija su archivo CSV'}</span>
          <span className="mt-1 hidden text-tinta-suave lg:block">o arrástrelo hasta aquí</span>
        </label>
        {aviso}
      </div>
    )
  }

  const cabeceras = dividirFila(valor.muestra.lineas[0], valor.delimitador)
  const filas = valor.muestra.lineas.slice(1).map((linea) => dividirFila(linea, valor.delimitador))
  const indiceMonto = cabeceras.indexOf(valor.columnaMonto)
  const ilegibles =
    indiceMonto < 0 ? 0 : filas.filter((f) => normalizarMonto(f[indiceMonto] ?? '', valor.separadorDecimal) === null).length

  /** Otra columna u otro separador cambian lo que se lee: se deduce de nuevo el resto del formato. */
  function releer(fijado: { delimitador: Delimitador; columnaMonto?: string }) {
    if (!valor) return
    onCambio({ ...valor, ...comoSeLee(detectarFormato(valor.muestra.lineas, fijado)) })
  }

  return (
    <div className="grid grid-cols-1 gap-5">
      <div
        className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border px-4 py-3 ${
          arrastrando ? 'border-petroleo bg-petroleo/8' : 'border-linea bg-papel/60'
        }`}
      >
        <div className="min-w-0">
          <p className="font-medium break-all">{valor.archivo.name}</p>
          <p className="cifra text-sm text-tinta-suave">
            {entero(valor.muestra.filas)} {valor.muestra.filas === 1 ? 'operación' : 'operaciones'}, {tamanoArchivo(valor.archivo.size)}
          </p>
        </div>
        <label
          {...arrastre}
          className="enlace inline-flex min-h-11 cursor-pointer items-center has-focus-visible:outline-2 has-focus-visible:outline-petroleo"
        >
          {entrada}
          {leyendo ? 'Leyendo…' : 'Cambiar archivo'}
        </label>
      </div>

      {aviso}

      <Lista
        etiqueta="¿Qué columna tiene los montos?"
        valor={valor.columnaMonto}
        onCambio={(columnaMonto) => releer({ delimitador: valor.delimitador, columnaMonto })}
        className="max-w-sm"
      >
        <option value="" disabled>
          Elija una columna
        </option>
        {cabeceras.filter(Boolean).map((c, i) => (
          <option key={`${c}-${i}`} value={c}>
            {c}
          </option>
        ))}
      </Lista>

      <figure className="min-w-0">
        <figcaption className="text-sm text-tinta-suave">Así leemos las primeras filas. ¿Se ven bien?</figcaption>
        <div className="mt-2 overflow-x-auto rounded-md border border-linea">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead>
              <tr className="bg-papel">
                {cabeceras.map((c, i) => (
                  <th
                    key={`${c}-${i}`}
                    className={`px-3 py-2 font-semibold ${i === indiceMonto ? 'bg-petroleo text-right text-hoja' : 'text-tinta-media'}`}
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="cifra">
              {filas.slice(0, FILAS_VISIBLES).map((fila, i) => (
                <tr key={i} className="border-t border-linea">
                  {cabeceras.map((c, j) => (
                    <td
                      key={`${c}-${j}`}
                      className={`max-w-56 truncate px-3 py-1.5 ${j === indiceMonto ? 'bg-petroleo/8 text-right font-medium' : 'text-tinta-media'}`}
                    >
                      {j === indiceMonto ? <MontoLeido texto={fila[j] ?? ''} separador={valor.separadorDecimal} /> : fila[j]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </figure>

      {ilegibles > 0 && (
        <p className="text-sm text-riesgo-medio">
          {ilegibles === filas.length
            ? 'No entendemos los montos de esta columna. Elija otra columna o corrija abajo cómo se escriben los decimales.'
            : `${entero(ilegibles)} de las primeras ${entero(filas.length)} filas no tienen un monto válido.`}
        </p>
      )}
      <Casilla
        marcada={valor.omitirInvalidas}
        onCambio={(omitirInvalidas) => onCambio({ ...valor, omitirInvalidas })}
        ayuda="Si no lo marca, el análisis se detiene y le dice qué filas corregir."
      >
        Continuar aunque haya filas con errores
      </Casilla>

      <details className="group">
        <summary className="enlace inline-flex min-h-11 list-none items-center text-[0.95rem] [&::-webkit-details-marker]:hidden">
          La tabla no se ve bien: corregir el formato
        </summary>
        <div className="mt-2 grid gap-4 sm:grid-cols-3">
          <Lista etiqueta="Separador de columnas" valor={valor.delimitador} onCambio={(v) => releer({ delimitador: v as Delimitador })}>
            {Object.entries(NOMBRE_DELIMITADOR).map(([clave, nombre]) => (
              <option key={clave} value={clave}>
                {nombre}
              </option>
            ))}
          </Lista>
          <Lista
            etiqueta="Montos escritos como"
            valor={valor.separadorDecimal}
            onCambio={(v) => onCambio({ ...valor, separadorDecimal: v as SeparadorDecimal })}
          >
            <option value=",">1.234,56</option>
            <option value=".">1,234.56</option>
          </Lista>
          <Lista
            etiqueta="Fechas escritas como"
            valor={valor.formatoFecha}
            onCambio={(formatoFecha) => onCambio({ ...valor, formatoFecha })}
          >
            {Object.entries(NOMBRE_FECHA).map(([clave, nombre]) => (
              <option key={clave} value={clave}>
                {nombre}
              </option>
            ))}
          </Lista>
        </div>
      </details>
    </div>
  )
}
