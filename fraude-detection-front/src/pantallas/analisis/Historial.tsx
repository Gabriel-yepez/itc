import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'

import { api, normalizarError, type ErrorApi, type ResumenAnalisis } from '../../api'
import { Aviso } from '../../componentes/Aviso'
import { RUTAS } from '../../rutas'
import { FilaAnalisis } from './FilaAnalisis'

const POR_PAGINA = 25

/** Página de `/analisis`: los análisis guardados, del más reciente al más antiguo. */
export function Historial() {
  const [lista, setLista] = useState<ResumenAnalisis[] | null>(null)
  const [hayMas, setHayMas] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<ErrorApi | null>(null)

  // La primera página reemplaza (si el efecto se repite, no duplica); las siguientes se agregan.
  const recibir = useCallback((pagina: ResumenAnalisis[], agregar: boolean) => {
    setLista((previa) => (agregar ? [...(previa ?? []), ...pagina] : pagina))
    setHayMas(pagina.length === POR_PAGINA)
  }, [])

  useEffect(() => {
    const control = new AbortController()
    api.analisis
      .listar({ limite: POR_PAGINA }, control.signal)
      .then((pagina) => recibir(pagina, false))
      .catch((e: unknown) => {
        const causa = normalizarError(e)
        if (causa.tipo !== 'cancelada') setError(causa)
      })
    return () => control.abort()
  }, [recibir])

  async function cargarMas() {
    setCargando(true)
    setError(null)
    try {
      recibir(await api.analisis.listar({ limite: POR_PAGINA, desplazamiento: lista?.length ?? 0 }), true)
    } catch (e) {
      setError(normalizarError(e))
    } finally {
      setCargando(false)
    }
  }

  return (
    <section>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="titulo text-3xl sm:text-4xl">Historial</h1>
        {lista && lista.length > 0 && (
          <Link to={RUTAS.nuevo} className="boton-primario">
            Nuevo análisis
          </Link>
        )}
      </div>

      {error && (
        <div className="mt-6">
          <Aviso titulo="No se pudo cargar el historial">{error.message}</Aviso>
        </div>
      )}

      {lista === null ? (
        !error && (
          <ul className="hoja mt-6 grid gap-px overflow-hidden" aria-busy="true" aria-label="Cargando el historial">
            {[0, 1, 2, 3].map((i) => (
              <li key={i} className="h-19 animate-pulse bg-papel-hondo/60" />
            ))}
          </ul>
        )
      ) : lista.length === 0 ? (
        <div className="hoja mt-6 px-6 py-12 text-center">
          <h2 className="titulo text-xl">Aún no hay análisis guardados</h2>
          <p className="mx-auto mt-2 max-w-md text-tinta-media">
            Suba un extracto para obtener el primero. Si solo quiere ver cómo funciona, hay datos de ejemplo.
          </p>
          <Link to={RUTAS.nuevo} className="boton-primario mt-6">
            Hacer el primer análisis
          </Link>
        </div>
      ) : (
        <ul className="hoja mt-6 divide-y divide-linea overflow-hidden">
          {lista.map((a) => (
            <FilaAnalisis key={a.id} analisis={a} />
          ))}
        </ul>
      )}

      {hayMas && (
        <button type="button" onClick={() => void cargarMas()} disabled={cargando} className="boton-secundario mt-5">
          {cargando ? 'Cargando…' : 'Cargar más'}
        </button>
      )}
    </section>
  )
}
