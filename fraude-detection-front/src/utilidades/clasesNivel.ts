import type { NivelRiesgo } from '../api'

/** Clases completas por nivel (Tailwind solo genera clases que aparecen literalmente en el código). */
export const ETIQUETA_NIVEL: Record<NivelRiesgo, string> = {
  bajo: 'bg-riesgo-bajo/10 text-riesgo-bajo',
  medio: 'bg-riesgo-medio/12 text-riesgo-medio',
  alto: 'bg-riesgo-alto/10 text-riesgo-alto',
  critico: 'bg-riesgo-critico text-hoja',
}

export const FONDO_NIVEL: Record<NivelRiesgo, string> = {
  bajo: 'bg-riesgo-bajo',
  medio: 'bg-riesgo-medio',
  alto: 'bg-riesgo-alto',
  critico: 'bg-riesgo-critico',
}
