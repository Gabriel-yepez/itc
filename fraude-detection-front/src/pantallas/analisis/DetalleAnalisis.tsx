import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'

import { api, normalizarError, type Analisis, type ErrorApi, type PerfilDeteccion } from '../../api'
import { Aviso } from '../../componentes/Aviso'
import { idAnalisis, RUTAS } from '../../rutas'
import { Expediente } from './Expediente'
import { NoEncontrada } from './NoEncontrada'

interface Props {
  perfiles: PerfilDeteccion[]
  /** Análisis recién ejecutado: si es el de la URL no hace falta pedirlo. */
  precargado: Analisis | null
}

/** Página de `/analisis/:id`. */
export function DetalleAnalisis({ perfiles, precargado }: Props) {
  const id = idAnalisis(useParams().id ?? '')
  if (id === null) return <NoEncontrada />
  if (precargado?.id === id) return <Expediente key={id} analisis={precargado} perfiles={perfiles} />
  // La clave descarta lo cargado al pasar de un análisis a otro.
  return <Carga key={id} id={id} perfiles={perfiles} />
}

function Carga({ id, perfiles }: { id: number; perfiles: PerfilDeteccion[] }) {
  const [analisis, setAnalisis] = useState<Analisis | null>(null)
  const [error, setError] = useState<ErrorApi | null>(null)

  useEffect(() => {
    const control = new AbortController()
    api.analisis
      .obtener(id, control.signal)
      .then(setAnalisis)
      .catch((e: unknown) => {
        const causa = normalizarError(e)
        if (causa.tipo !== 'cancelada') setError(causa)
      })
    return () => control.abort()
  }, [id])

  if (analisis) return <Expediente analisis={analisis} perfiles={perfiles} />
  if (error?.estado === 404) return <NoEncontrada />
  if (error) {
    return (
      <div className="grid justify-items-start gap-5">
        <Aviso titulo="No se pudo abrir el análisis">{error.message}</Aviso>
        <Link to={RUTAS.analisis} className="boton-secundario">
          Ir al historial
        </Link>
      </div>
    )
  }
  return (
    <div className="grid gap-6" role="status" aria-label="Abriendo análisis">
      <div className="h-12 max-w-md animate-pulse rounded-md bg-papel-hondo" />
      <div className="h-72 animate-pulse rounded-xl bg-papel-hondo" />
      <div className="h-56 animate-pulse rounded-xl bg-papel-hondo" />
    </div>
  )
}
