import { trazarRoseta, RADIO, ROSETA_REGULAR } from './geometriaRoseta'

interface Props {
  /** Observado / esperado para los dígitos del 1 al 9. Sin ellas, la figura regular. */
  razones?: readonly number[]
  /** Texto alternativo; si se omite la figura es decorativa. */
  descripcion?: string
  /** Grosor en unidades del dibujo (280 de lado): cuanto más grande se muestre, más fino. */
  trazo?: number
  className?: string
}

/** Roseta de seguridad, como la de un billete: regular si los montos son naturales. */
export function Roseta({ razones = ROSETA_REGULAR, descripcion, trazo = 0.7, className = '' }: Props) {
  const { exterior, interior } = trazarRoseta(razones)
  const margen = RADIO * 1.4
  const linea = 'animate-trazar fill-none [stroke-dasharray:1]'
  return (
    <svg
      viewBox={`${-margen} ${-margen} ${margen * 2} ${margen * 2}`}
      className={className}
      {...(descripcion ? { role: 'img', 'aria-label': descripcion } : { 'aria-hidden': true })}
    >
      {exterior.map((d) => (
        <path key={d} d={d} pathLength={1} strokeWidth={trazo} className={`${linea} stroke-petroleo`} />
      ))}
      {interior.map((d) => (
        <path key={d} d={d} pathLength={1} strokeWidth={trazo} className={`${linea} stroke-rosa`} />
      ))}
    </svg>
  )
}
