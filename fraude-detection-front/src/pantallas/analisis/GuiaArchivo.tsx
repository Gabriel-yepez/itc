import type { ReactNode } from 'react'

import { Desplegable } from '../../componentes/Desplegable'
import { entero } from '../../utilidades/formato'

interface Props {
  maxMb: number
  maxFilas: number
  /** Operaciones válidas por debajo de las cuales el resultado es solo orientativo (del perfil). */
  muestraMinima: number
  onDescargarPlantilla: () => void
}

const OPCIONALES: { nombre: string; descripcion: string; ejemplo: string }[] = [
  { nombre: 'fecha', descripcion: 'Lleva a bolívares digitales los montos anteriores a 2008, 2018 o 2021.', ejemplo: '15/03/2024' },
  { nombre: 'moneda', descripcion: 'VES o USD. Si falta, VES.', ejemplo: 'USD' },
  {
    nombre: 'canal',
    descripcion: 'Pago Móvil, Transferencia, Punto de venta, Biopago, Efectivo, Divisas, Criptoactivos u Otro. Si falta, Otro.',
    ejemplo: 'Pago Móvil',
  },
  { nombre: 'tipo', descripcion: 'Débito o Crédito.', ejemplo: 'Débito' },
  { nombre: 'cuenta', descripcion: 'Identificador, mejor anonimizado. Permite comparar cuentas entre sí.', ejemplo: 'cta-0777' },
  { nombre: 'tasa_bcv', descripcion: 'Bs por US$ del día, para convertir montos en otra moneda.', ejemplo: '36,50' },
  { nombre: 'id', descripcion: 'Referencia de la operación. No interviene en el cálculo.', ejemplo: 'TX-001' },
]

/** Lo que hay que saber del archivo antes de subirlo; el detalle se abre a petición. */
export function GuiaArchivo({ maxMb, maxFilas, muestraMinima, onDescargarPlantilla }: Props) {
  return (
    <section className="hoja px-5 pt-5 pb-1.5 sm:px-6" aria-labelledby="guia-archivo">
      <h2 id="guia-archivo" className="font-semibold">
        Qué necesita su archivo
      </h2>
      <ul className="mt-3 grid gap-2.5 text-[0.95rem] text-tinta-media">
        <Requisito>
          Formato <strong>CSV</strong>, con los nombres de las columnas en la primera fila.
        </Requisito>
        <Requisito>
          Una columna con los <strong>montos</strong>. Las demás son opcionales.
        </Requisito>
        <Requisito>
          Al menos <strong>{entero(muestraMinima)} operaciones</strong> para un resultado confiable.
        </Requisito>
        <Requisito>
          Hasta {entero(maxFilas)} operaciones o {maxMb}&nbsp;MB.
        </Requisito>
      </ul>
      <button type="button" onClick={onDescargarPlantilla} className="enlace my-3 min-h-11 text-[0.95rem]">
        Descargar una plantilla
      </button>

      <div className="divide-y divide-linea border-t border-linea text-[0.95rem]">
        <Desplegable titulo="Lo tengo en Excel">
          <ol className="grid list-decimal gap-1.5 pl-5 text-tinta-media">
            <li>Abra el libro y elija Archivo, Guardar como.</li>
            <li>En el tipo de archivo, elija «CSV UTF-8 (delimitado por comas)».</li>
            <li>Suba aquí el archivo .csv que se creó.</li>
          </ol>
        </Desplegable>
        <Desplegable titulo="Columnas opcionales">
          <p className="mb-3 text-tinta-media">
            Pueden ir en cualquier orden, con estos nombres exactos. Las columnas con otros nombres se ignoran.
          </p>
          <dl className="grid gap-3">
            {OPCIONALES.map((columna) => (
              <div key={columna.nombre}>
                <dt className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <strong className="font-semibold">{columna.nombre}</strong>
                  <span className="cifra text-sm text-tinta-suave">ej. {columna.ejemplo}</span>
                </dt>
                <dd className="text-sm text-tinta-media">{columna.descripcion}</dd>
              </div>
            ))}
          </dl>
        </Desplegable>
        <Desplegable titulo="Cómo tener un buen resultado">
          <ul className="grid list-disc gap-1.5 pl-5 text-tinta-media">
            <li>Incluya montos de tamaños muy distintos, por ejemplo de 10 a 100.000.</li>
            <li>Evite mezclar tarifas fijas o cuotas iguales: no siguen el patrón natural.</li>
            <li>Los montos deben ser mayores que cero. Se aceptan «Bs.», «$» y separador de miles.</li>
          </ul>
        </Desplegable>
        <Desplegable titulo="Qué pasa con mis datos">
          <p className="text-tinta-media">
            El archivo no se guarda. Queda el resultado del análisis, cifrado, con las operaciones que conviene revisar
            (100 como máximo, con su cuenta y su monto). También puede elegir que no se guarde nada.
          </p>
        </Desplegable>
      </div>
    </section>
  )
}

function Requisito({ children }: { children: ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <svg viewBox="0 0 16 16" className="mt-1 size-4 shrink-0 fill-none stroke-petroleo" aria-hidden="true">
        <path d="m3 8.5 3.2 3.2L13 5" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{children}</span>
    </li>
  )
}
