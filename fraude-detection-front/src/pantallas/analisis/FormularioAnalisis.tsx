import { useId, useState, type FormEvent } from 'react'

import type {
  Canal,
  CriterioAgrupacion,
  ErrorApi,
  Moneda,
  OpcionesAnalisisCsv,
  PerfilDeteccion,
  SobrescriturasParametros,
  SolicitudAnalisis,
} from '../../api'
import { Aviso } from '../../componentes/Aviso'
import { Casilla, Lista, Opciones, Texto } from '../../componentes/Campos'
import { Desplegable } from '../../componentes/Desplegable'
import { AGRUPACION, CANAL } from '../../utilidades/etiquetas'
import { formatoDe, type ArchivoCsv } from '../../utilidades/csv'
import { entero } from '../../utilidades/formato'
import {
  descargarTexto,
  ejemploManipulado,
  ejemploNatural,
  leerMontos,
  PLANTILLA_CSV,
  type SeparadorDecimal,
} from '../../utilidades/montos'
import { CargaArchivo } from './CargaArchivo'
import { GuiaArchivo } from './GuiaArchivo'

export type Pedido =
  | { tipo: 'json'; solicitud: SolicitudAnalisis; etiqueta: string }
  | { tipo: 'csv'; archivo: File; opciones: OpcionesAnalisisCsv; etiqueta: string }

type Fuente = 'csv' | 'pegar'

/** Ajustes rápidos sobre el perfil; se guardan como texto tal como los escribe el usuario. */
interface Ajustes {
  moneda_base: Moneda
  tasa_bcv_predeterminada: string
  monto_minimo: string
  tamano_muestra_minimo: string
  agrupar_por: CriterioAgrupacion | ''
}

const MAX_MB = 50
const MAX_TRANSACCIONES = 500_000
const MUESTRA_MINIMA = 300
const DECIMAL = /^\d+(\.\d+)?$/

const aDecimal = (texto: string): string | null => {
  const limpio = texto.trim().replace(',', '.')
  return DECIMAL.test(limpio) ? limpio : null
}

/** Solo los ajustes que difieren del perfil, o el mensaje de error del primero que no sea válido. */
function sobrescrituras(cambios: Partial<Ajustes>, base: Ajustes): SobrescriturasParametros | string {
  const resultado: SobrescriturasParametros = {}
  const cambio = <K extends keyof Ajustes>(clave: K): Ajustes[K] | undefined =>
    cambios[clave] === base[clave] ? undefined : cambios[clave]

  resultado.moneda_base = cambio('moneda_base')

  const agrupar = cambio('agrupar_por')
  if (agrupar !== undefined) resultado.agrupar_por = agrupar || null

  const muestra = cambio('tamano_muestra_minimo')
  if (muestra !== undefined) {
    const n = Number(muestra)
    if (!Number.isInteger(n) || n < 30) return 'El mínimo de operaciones debe ser un número entero de 30 o más.'
    resultado.tamano_muestra_minimo = n
  }

  const tasa = cambio('tasa_bcv_predeterminada')
  if (tasa !== undefined) {
    const valor = tasa.trim() ? aDecimal(tasa) : null
    if (tasa.trim() && !Number(valor)) return 'La tasa BCV debe ser un número mayor que 0, por ejemplo 36,50.'
    resultado.tasa_bcv_predeterminada = valor
  }

  const minimo = cambio('monto_minimo')
  if (minimo !== undefined) {
    const valor = aDecimal(minimo)
    if (valor === null) return 'El monto mínimo debe ser un número, por ejemplo 10 o 10,50.'
    resultado.monto_minimo = valor
  }
  // Sin las claves indefinidas: "sin cambios" debe verse como un objeto vacío.
  return Object.fromEntries(Object.entries(resultado).filter(([, v]) => v !== undefined))
}

interface Props {
  perfiles: PerfilDeteccion[]
  errorPerfiles: ErrorApi | null
  onReintentarPerfiles: () => void
  /** Descripción del análisis en marcha, o null. */
  enCurso: string | null
  errorEnvio: ErrorApi | null
  onEnviar: (pedido: Pedido) => void
  onCancelar: () => void
}

export function FormularioAnalisis({
  perfiles,
  errorPerfiles,
  onReintentarPerfiles,
  enCurso,
  errorEnvio,
  onEnviar,
  onCancelar,
}: Props) {
  const id = useId()
  const [fuente, setFuente] = useState<Fuente>('csv')
  const [csv, setCsv] = useState<ArchivoCsv | null>(null)
  const [texto, setTexto] = useState('')
  const [separador, setSeparador] = useState<SeparadorDecimal>(',')
  const [moneda, setMoneda] = useState<Moneda>('VES')
  const [canal, setCanal] = useState<Canal>('otro')
  const [perfilId, setPerfilId] = useState<number | null>(null)
  const [cambios, setCambios] = useState<Partial<Ajustes>>({})
  const [descripcion, setDescripcion] = useState('')
  const [guardar, setGuardar] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** Error del servidor que ya no aplica porque se cambiaron los datos. */
  const [errorAtendido, setErrorAtendido] = useState<ErrorApi | null>(null)

  const perfil = perfiles.find((p) => p.id === perfilId) ?? perfiles.find((p) => p.predeterminado) ?? perfiles[0]
  const lectura = leerMontos(texto, separador)
  const operaciones = fuente === 'csv' ? (csv?.muestra.filas ?? 0) : lectura.montos.length

  const base: Ajustes | null = perfil
    ? {
        moneda_base: perfil.parametros.moneda_base,
        tasa_bcv_predeterminada: perfil.parametros.tasa_bcv_predeterminada ?? '',
        monto_minimo: perfil.parametros.monto_minimo,
        tamano_muestra_minimo: String(perfil.parametros.tamano_muestra_minimo),
        agrupar_por: perfil.parametros.agrupar_por ?? '',
      }
    : null
  const ajuste = <K extends keyof Ajustes>(clave: K): Ajustes[K] | '' => cambios[clave] ?? base?.[clave] ?? ''
  const cambiar = <K extends keyof Ajustes>(clave: K, valor: Ajustes[K]) => setCambios((c) => ({ ...c, [clave]: valor }))
  const muestraMinima = Number(ajuste('tamano_muestra_minimo')) || MUESTRA_MINIMA

  function limpiarErrores() {
    setError(null)
    setErrorAtendido(errorEnvio)
  }

  function usarEjemplo(generar: (separador: SeparadorDecimal) => string, nombre: string) {
    limpiarErrores()
    setFuente('pegar')
    setTexto(generar(separador))
    setDescripcion(nombre)
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (enCurso || !perfil || !base) return
    limpiarErrores()

    const parametros = sobrescrituras(cambios, base)
    if (typeof parametros === 'string') {
      setError(parametros)
      return
    }
    const comunes = {
      parametros: Object.keys(parametros).length ? parametros : undefined,
      descripcion: descripcion.trim() || undefined,
      guardar,
    }

    if (fuente === 'csv') {
      if (!csv) setError('Elija primero un archivo CSV.')
      else if (!csv.columnaMonto) setError('Indique qué columna tiene los montos.')
      else {
        onEnviar({
          tipo: 'csv',
          archivo: csv.archivo,
          etiqueta: `Analizando ${csv.archivo.name}…`,
          opciones: { ...comunes, perfilId: perfil.id, formato: formatoDe(csv) },
        })
      }
      return
    }

    if (lectura.montos.length === 0) {
      setError('Pegue al menos un monto, uno por línea.')
      return
    }
    if (lectura.montos.length > MAX_TRANSACCIONES) {
      setError(`Se admiten como máximo ${entero(MAX_TRANSACCIONES)} montos por análisis.`)
      return
    }
    onEnviar({
      tipo: 'json',
      etiqueta: `Analizando ${entero(lectura.montos.length)} montos…`,
      solicitud: {
        ...comunes,
        perfil_id: perfil.id,
        transacciones: lectura.montos.map((monto) => ({ monto, moneda, canal })),
      },
    })
  }

  const errorServidor = errorEnvio === errorAtendido ? null : errorEnvio

  return (
    <>
      <h1 className="titulo text-3xl sm:text-4xl">Analizar operaciones</h1>
      <p className="mt-2 max-w-2xl text-tinta-media">
        Suba un extracto y sabrá si sus montos parecen naturales o fabricados. Comparamos sus dígitos con los que
        predice la Ley de Benford.
      </p>

      <div className="mt-7 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <form onSubmit={enviar} noValidate className="hoja min-w-0">
          <div className="grid grid-cols-1 gap-5 p-4 sm:p-7">
            <Opciones
              leyenda="Origen de los datos"
              valor={fuente}
              onCambio={(valor) => {
                setFuente(valor)
                limpiarErrores()
              }}
              opciones={[
                { valor: 'csv', texto: 'Subir archivo' },
                { valor: 'pegar', texto: 'Pegar montos' },
              ]}
            />

            {fuente === 'csv' ? (
              <CargaArchivo
                maxMb={MAX_MB}
                maxFilas={MAX_TRANSACCIONES}
                valor={csv}
                onCambio={(nuevo) => {
                  limpiarErrores()
                  setCsv(nuevo)
                }}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label htmlFor={`${id}-montos`} className="etiqueta">
                    Montos, uno por línea
                  </label>
                  <textarea
                    id={`${id}-montos`}
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    rows={8}
                    spellCheck={false}
                    placeholder={separador === ',' ? '1.520,75\n48,00\n12.300,00' : '1,520.75\n48.00\n12,300.00'}
                    aria-describedby={`${id}-conteo`}
                    className="control cifra resize-y"
                  />
                  <p id={`${id}-conteo`} className="cifra mt-1.5 text-sm text-tinta-suave" aria-live="polite">
                    {lectura.montos.length === 1 ? '1 monto válido' : `${entero(lectura.montos.length)} montos válidos`}
                    {lectura.lineasInvalidas > 0 && (
                      <span className="text-riesgo-medio">
                        {lectura.lineasInvalidas === 1
                          ? '. Se ignora 1 línea que no es un monto.'
                          : `. Se ignoran ${entero(lectura.lineasInvalidas)} líneas que no son montos.`}
                      </span>
                    )}
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Lista etiqueta="Montos escritos como" valor={separador} onCambio={(v) => setSeparador(v as SeparadorDecimal)}>
                    <option value=",">1.234,56</option>
                    <option value=".">1,234.56</option>
                  </Lista>
                  <Lista etiqueta="Moneda" valor={moneda} onCambio={(v) => setMoneda(v as Moneda)}>
                    <option value="VES">Bolívares</option>
                    <option value="USD">Dólares</option>
                  </Lista>
                  <Lista etiqueta="Canal" valor={canal} onCambio={(v) => setCanal(v as Canal)}>
                    {Object.entries(CANAL).map(([valor, nombre]) => (
                      <option key={valor} value={valor}>
                        {nombre}
                      </option>
                    ))}
                  </Lista>
                </div>
              </div>
            )}

            {operaciones > 0 && operaciones < muestraMinima && (
              <Aviso tipo="advertencia" titulo="Son pocas operaciones">
                Con menos de {entero(muestraMinima)} el resultado es solo orientativo. Si puede, use un período más largo.
              </Aviso>
            )}

            {operaciones === 0 && (
              <p className="text-[0.95rem] text-tinta-media">
                ¿Quiere probar primero? Use montos{' '}
                <button type="button" onClick={() => usarEjemplo(ejemploNatural, 'Ejemplo con montos naturales')} className="enlace">
                  naturales
                </button>{' '}
                o{' '}
                <button type="button" onClick={() => usarEjemplo(ejemploManipulado, 'Ejemplo con montos fabricados')} className="enlace">
                  fabricados
                </button>{' '}
                de ejemplo.
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-5 border-t border-linea p-4 sm:p-7">
            <div className="grid gap-5 sm:grid-cols-2">
              <Texto
                etiqueta={
                  <>
                    Nombre del análisis <span className="font-normal text-tinta-suave">(opcional)</span>
                  </>
                }
                value={descripcion}
                maxLength={255}
                onCambio={setDescripcion}
                placeholder="Pago Móvil Maracay, marzo"
                ayuda="Le servirá para encontrarlo en el historial."
              />
              {perfil ? (
                <Lista
                  etiqueta="Perfil de detección"
                  valor={perfil.id}
                  onCambio={(valor) => {
                    setPerfilId(Number(valor))
                    setCambios({}) // los ajustes se recalculan desde el nuevo perfil
                  }}
                  ayuda={perfil.descripcion}
                >
                  {perfiles.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </Lista>
              ) : errorPerfiles ? (
                <Aviso titulo="No se cargaron los perfiles">
                  {errorPerfiles.message}{' '}
                  <button type="button" onClick={onReintentarPerfiles} className="enlace">
                    Reintentar
                  </button>
                </Aviso>
              ) : (
                <p className="self-center text-tinta-suave">Cargando perfiles…</p>
              )}
            </div>

            <Casilla marcada={guardar} onCambio={setGuardar}>
              Guardar el resultado en el historial
            </Casilla>

            <Desplegable
              titulo="Ajustes avanzados"
              resumen="Moneda, tasa BCV, monto mínimo y comparación por cuenta o canal"
              className="border-t border-linea pt-2"
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <Lista etiqueta="Analizar en" valor={ajuste('moneda_base')} onCambio={(v) => cambiar('moneda_base', v as Moneda)}>
                  <option value="VES">Bolívares</option>
                  <option value="USD">Dólares</option>
                </Lista>
                <Texto
                  etiqueta="Tasa BCV (Bs por US$)"
                  inputMode="decimal"
                  placeholder="36,50"
                  value={ajuste('tasa_bcv_predeterminada')}
                  onCambio={(v) => cambiar('tasa_bcv_predeterminada', v)}
                  ayuda="Para las operaciones que no traen su propia tasa."
                />
                <Texto
                  etiqueta="Ignorar montos menores a"
                  inputMode="decimal"
                  value={ajuste('monto_minimo')}
                  onCambio={(v) => cambiar('monto_minimo', v)}
                />
                <Texto
                  etiqueta="Mínimo de operaciones"
                  type="number"
                  min={30}
                  step={1}
                  value={ajuste('tamano_muestra_minimo')}
                  onCambio={(v) => cambiar('tamano_muestra_minimo', v)}
                  ayuda="Con menos, el resultado no suma puntaje."
                />
                <Lista
                  etiqueta="Comparar resultados"
                  valor={ajuste('agrupar_por')}
                  onCambio={(v) => cambiar('agrupar_por', v as CriterioAgrupacion | '')}
                >
                  <option value="">Todo junto</option>
                  {Object.entries(AGRUPACION).map(([valor, nombre]) => (
                    <option key={valor} value={valor}>
                      {nombre}
                    </option>
                  ))}
                </Lista>
              </div>
            </Desplegable>

            <div className="grid grid-cols-1 gap-4" aria-live="polite">
              {error && <Aviso>{error}</Aviso>}
              {!error && !enCurso && errorServidor && (
                <Aviso titulo="El análisis no se completó" validaciones={errorServidor.validaciones}>
                  {errorServidor.message}
                </Aviso>
              )}
              {enCurso ? (
                <div className="rounded-md bg-papel p-4">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <p className="min-w-0 font-medium break-words">{enCurso}</p>
                    <button type="button" onClick={onCancelar} className="enlace min-h-11 text-[0.95rem]">
                      Cancelar
                    </button>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-papel-hondo" aria-hidden="true">
                    <div className="h-full w-2/5 animate-barrido rounded-full bg-petroleo" />
                  </div>
                </div>
              ) : (
                <button type="submit" disabled={!perfil} className="boton-primario w-full text-lg sm:w-auto sm:justify-self-start sm:px-8">
                  {operaciones > 1 ? `Analizar ${entero(operaciones)} operaciones` : 'Analizar'}
                </button>
              )}
            </div>
          </div>
        </form>

        <GuiaArchivo
          maxMb={MAX_MB}
          maxFilas={MAX_TRANSACCIONES}
          muestraMinima={muestraMinima}
          onDescargarPlantilla={() => descargarTexto('plantilla_transacciones.csv', PLANTILLA_CSV)}
        />
      </div>
    </>
  )
}
