import { useEffect, useState, type RefObject } from 'react'

const ANCHO_INICIAL = 760
const ANCHO_MINIMO = 220

/**
 * Ancho real del contenedor. El SVG se dibuja a escala 1:1 en vez de reducir un lienzo fijo:
 * así los rótulos conservan su tamaño en el móvil en lugar de encogerse hasta ser ilegibles.
 */
export function useAncho(ref: RefObject<HTMLElement | null>): number {
  const [ancho, setAncho] = useState(ANCHO_INICIAL)
  useEffect(() => {
    const elemento = ref.current
    if (!elemento) return
    const observador = new ResizeObserver(([entrada]) => {
      if (entrada) setAncho(Math.max(ANCHO_MINIMO, Math.round(entrada.contentRect.width)))
    })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [ref])
  return ancho
}
