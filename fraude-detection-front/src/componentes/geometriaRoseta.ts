/**
 * Geometría de la roseta de seguridad (guilloché), el entramado de los billetes y cheques.
 * Tiene nueve pétalos, uno por cada primer dígito: con proporciones naturales sale regular y
 * cada dígito que aparece de más o de menos estira o encoge el suyo.
 */

const PUNTOS = 540
const CURVAS = 11
const DIGITOS = 9
const VUELTA = Math.PI * 2

export const RADIO = 100
export const ROSETA_REGULAR: readonly number[] = Array.from({ length: DIGITOS }, () => 1)

/** Desviación (observado / esperado) en un ángulo, suavizada entre un pétalo y el siguiente. */
function desviacion(razones: readonly number[], angulo: number): number {
  const posicion = (angulo / VUELTA) * DIGITOS
  const i = Math.floor(posicion) % DIGITOS
  const t = (1 - Math.cos((posicion % 1) * Math.PI)) / 2
  return razones[i] * (1 - t) + razones[(i + 1) % DIGITOS] * t
}

function curva(razones: readonly number[], fase: number, base: number, amplitud: number, ondas: number): string {
  let camino = ''
  for (let p = 0; p < PUNTOS; p++) {
    const angulo = (p / PUNTOS) * VUELTA
    const petalo = 0.62 + 0.38 * Math.cos(DIGITOS * angulo)
    const radio = RADIO * desviacion(razones, angulo) * (base + amplitud * petalo * Math.cos(ondas * angulo + fase))
    camino += `${p ? 'L' : 'M'}${(radio * Math.sin(angulo)).toFixed(1)} ${(-radio * Math.cos(angulo)).toFixed(1)}`
  }
  return `${camino}Z`
}

export interface Roseta {
  exterior: string[]
  interior: string[]
}

/** `razones`: observado / esperado del 1 al 9, el 1 arriba y en el sentido del reloj. */
export function trazarRoseta(razones: readonly number[]): Roseta {
  // Se acota para que un dígito ausente o disparado deforme la figura sin romperla.
  const acotadas = razones.map((r) => Math.min(1.4, Math.max(0.55, 1 + (r - 1) * 0.45)))
  const fases = Array.from({ length: CURVAS }, (_, k) => (k / CURVAS) * VUELTA)
  return {
    exterior: fases.map((fase) => curva(acotadas, fase, 0.66, 0.32, DIGITOS * 2)),
    interior: fases.map((fase) => curva(acotadas, -fase, 0.36, 0.2, DIGITOS)),
  }
}
