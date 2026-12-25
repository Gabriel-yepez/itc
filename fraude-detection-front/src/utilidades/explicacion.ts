import type { FrecuenciaDigito, NivelRiesgo, OperacionSenalada, PruebaBenford, ResultadoAnalisis, ResultadoPrueba } from '../api'
import { entero, monto, porcentaje } from './formato.ts'

/** Traduce el resultado estadístico a frases que se entienden sin saber de estadística. */

export interface Dictamen {
  titulo: string
  detalle: string
  /** false: no hubo datos suficientes y el puntaje no dice nada. */
  concluyente: boolean
}

const DICTAMEN: Record<NivelRiesgo, Omit<Dictamen, 'concluyente'>> = {
  bajo: {
    titulo: 'Los montos parecen naturales',
    detalle: 'No hay señales relevantes de cifras fabricadas. Esto no descarta otros tipos de fraude.',
  },
  medio: {
    titulo: 'Hay señales que conviene revisar',
    detalle: 'Parte de los montos se aparta del patrón natural. Empiece por los puntos marcados abajo.',
  },
  alto: {
    titulo: 'Varias señales apuntan a montos alterados',
    detalle: 'Revise los puntos marcados abajo y pida los soportes de esas operaciones. Es un indicio, no una prueba.',
  },
  critico: {
    titulo: 'Señales fuertes de montos fabricados',
    detalle: 'Priorice este caso: revise los puntos marcados abajo y pida los soportes de esas operaciones. Es un indicio, no una prueba.',
  },
}

export function dictamen(r: ResultadoAnalisis, muestraMinima: number): Dictamen {
  if (r.puntaje === 0 && !r.pruebas.some((p) => p.muestra_suficiente)) {
    return {
      titulo: 'Faltan datos para dar un resultado',
      detalle: `Se analizaron ${entero(r.total_analizadas)} operaciones y se necesitan al menos ${entero(muestraMinima)}. Repita el análisis con un período más largo.`,
      concluyente: false,
    }
  }
  return { ...DICTAMEN[r.nivel_riesgo], concluyente: true }
}

/** Qué pensar y qué hacer ante una señal, para quien no sabe de estadística. */
export interface Guia {
  significado: string
  causasNormales: string
  accion: string
}

export interface Revision {
  clave: string
  titulo: string
  detalle: string
  estado: 'alerta' | 'normal' | 'sin_datos'
  /** Solo en las alertas. */
  guia?: Guia
}

const GUIA: Record<PruebaBenford | 'umbral' | 'redondeo', Guia> = {
  primer_digito: {
    significado: 'Quien inventa montos suele repartir los dígitos a su gusto y usa de más los que en la realidad aparecen poco.',
    causasNormales: 'Tarifas o cuotas fijas, productos de precio parecido o pagos con un tope.',
    accion: 'Mire si las operaciones con esos dígitos comparten cuenta, fecha o responsable, y pida sus soportes.',
  },
  segundo_digito: {
    significado: 'Algunos montos pudieron retocarse: a veces se cambia una sola cifra para pasar un control.',
    causasNormales: 'Precios que se repiten mucho, como 1.990 o 2.990.',
    accion: 'Compare el monto registrado con el de la factura o el comprobante original.',
  },
  primeros_dos_digitos: {
    significado: 'Montos iguales o casi iguales se repiten demasiado. Puede haber pagos duplicados o ajustados para no pasar de un límite.',
    causasNormales: 'Mensualidades, comisiones o precios fijos.',
    accion: 'Busque montos repetidos y confirme que cada pago corresponde a algo distinto.',
  },
  ultimos_dos_digitos: {
    significado: 'Las últimas cifras no deberían tener favoritas. Si una se repite, el monto pudo escribirse a mano y no salir de una venta real.',
    causasNormales: 'Precios redondeados, abonos o retiros de efectivo.',
    accion: 'Pida la factura o el contrato que explique el monto exacto.',
  },
  umbral: {
    significado: 'Un pago grande pudo dividirse en varios más pequeños para no llegar al límite y evitar un control.',
    causasNormales: 'Un tope conocido que los clientes usan completo, como un límite diario.',
    accion: 'Sume las operaciones de la misma cuenta en días cercanos. Si juntas pasan el límite, pida una explicación.',
  },
  redondeo: {
    significado: 'Los montos inventados o calculados a ojo suelen ser redondos; una venta o una factura real casi nunca lo es.',
    causasNormales: 'Préstamos, abonos, ahorros o transferencias entre personas.',
    accion: 'Pida el documento que justifique el monto, empezando por los más altos.',
  },
}

const REVISION_PRUEBA: Record<PruebaBenford, { titulo: string; montos: string }> = {
  primer_digito: { titulo: 'Con qué dígito empiezan los montos', montos: 'montos que empiezan por' },
  segundo_digito: { titulo: 'Cuál es el segundo dígito', montos: 'montos cuyo segundo dígito es' },
  primeros_dos_digitos: { titulo: 'Con qué dos dígitos empiezan', montos: 'montos que empiezan por' },
  ultimos_dos_digitos: { titulo: 'En qué dos dígitos terminan', montos: 'montos que terminan en' },
}

const EJEMPLO: Record<PruebaBenford, (d: string) => string> = {
  primer_digito: (d) => `${d}.250 o ${d}8,00`,
  segundo_digito: (d) => `1${d}0 o 3.${d}00`,
  primeros_dos_digitos: (d) => `${d}0 o ${d[0]}.${d[1]}00`,
  ultimos_dos_digitos: (d) => `1.2${d} o 3${d},50 (los céntimos no cuentan)`,
}

/** El dígito como se muestra: los dos últimos conservan el cero («05»). */
export const textoDigito = (prueba: PruebaBenford, digito: number): string =>
  prueba === 'ultimos_dos_digitos' ? String(digito).padStart(2, '0') : String(digito)

/** Con muy pocos montos cualquier dígito se aleja: señalarlo como raro sería una falsa alarma. */
export const esAnormal = (p: ResultadoPrueba, f: FrecuenciaDigito): boolean => p.muestra_suficiente && f.atipico

export interface LecturaDigito {
  titulo: string
  /** Montos de ejemplo con ese dígito. */
  ejemplo: string
  comparacion: string
  conclusion: string
  estado: Revision['estado']
}

/** Lo que dice una barra del gráfico, en palabras. */
export function leerDigito(p: ResultadoPrueba, f: FrecuenciaDigito): LecturaDigito {
  const digito = textoDigito(p.prueba, f.digito)
  const { montos } = REVISION_PRUEBA[p.prueba]
  const base = {
    titulo: `${montos[0].toUpperCase()}${montos.slice(1)} ${digito}`,
    ejemplo: EJEMPLO[p.prueba](digito),
    comparacion: `Hay ${entero(f.observados)} de ${entero(p.n)} (${porcentaje(f.proporcion)}). En montos naturales serían cerca de ${entero(Math.round(p.n * f.esperada))} (${porcentaje(f.esperada)}).`,
  }
  if (!p.muestra_suficiente) {
    return { ...base, estado: 'sin_datos', conclusion: 'Con tan pocos montos no se puede sacar una conclusión.' }
  }
  if (!f.atipico) {
    return { ...base, estado: 'normal', conclusion: 'Está dentro de lo normal: la diferencia se explica por el azar.' }
  }
  return {
    ...base,
    estado: 'alerta',
    conclusion:
      f.proporcion > f.esperada
        ? 'Hay más de lo normal y el azar no lo explica: conviene revisar estos montos.'
        : 'Hay menos de lo normal. No es raro si otro dígito tiene de más: revise primero ese.',
  }
}

/** Posición de la barra que conviene explicar primero: la que más sobra o, si no hay, la primera. */
export function digitoDestacado(p: ResultadoPrueba): number {
  let destacado = 0
  let mayor = 0
  p.frecuencias.forEach((f, i) => {
    const exceso = f.proporcion / f.esperada
    if (esAnormal(p, f) && exceso > 1 && exceso > mayor) {
      destacado = i
      mayor = exceso
    }
  })
  return destacado
}

const MAX_DIGITOS = 6

function enumerar(partes: string[]): string {
  return partes.length < 2 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

function revisarPrueba(p: ResultadoPrueba): Revision {
  const { titulo, montos } = REVISION_PRUEBA[p.prueba]
  const base = { clave: p.prueba, titulo }
  if (!p.muestra_suficiente) {
    return { ...base, estado: 'sin_datos', detalle: 'Hay muy pocas operaciones para evaluarlo; no suma al puntaje.' }
  }
  if (p.puntos === 0) return { ...base, estado: 'normal', detalle: 'Sigue el patrón natural.' }

  const sobran = p.frecuencias
    .filter((f) => f.atipico && f.proporcion > f.esperada)
    .sort((a, b) => b.proporcion / b.esperada - a.proporcion / a.esperada)
    .slice(0, MAX_DIGITOS)
    .map((f) => f.digito)
    .sort((a, b) => a - b)
    .map((d) => textoDigito(p.prueba, d))
  return {
    ...base,
    estado: 'alerta',
    guia: GUIA[p.prueba],
    detalle: sobran.length
      ? `Hay más de lo normal de ${montos} ${enumerar(sobran)}.`
      : 'El conjunto se aparta del patrón natural, sin un dígito que destaque.',
  }
}

const ORDEN: Record<Revision['estado'], number> = { alerta: 0, normal: 1, sin_datos: 2 }

/** Todo lo que se comprobó, con lo que requiere atención primero. */
export function revisiones(r: ResultadoAnalisis): Revision[] {
  const lista = r.pruebas.map(revisarPrueba)
  for (const u of r.umbrales) {
    const banda = `entre ${monto(u.banda_inferior_desde, u.moneda)} y ${monto(u.monto, u.moneda)}`
    // La API solo lo cuenta en las advertencias: "… no se compararon con 'nombre' porque falta la tasa BCV…".
    const incompleto = !u.alerta && r.advertencias.some((a) => a.includes(`'${u.nombre}'`))
    const operaciones = u.en_banda_inferior === 1 ? 'operación' : 'operaciones'
    lista.push({
      clave: `umbral-${u.nombre}`,
      titulo: `Montos justo por debajo de «${u.nombre}»`,
      estado: u.alerta ? 'alerta' : incompleto ? 'sin_datos' : 'normal',
      guia: u.alerta ? GUIA.umbral : undefined,
      detalle: u.alerta
        ? `${entero(u.en_banda_inferior)} ${operaciones} ${banda}, frente a ${entero(u.en_banda_superior)} justo por encima.`
        : incompleto
          ? 'Hay operaciones sin tasa BCV y no se pudieron comparar. Indique la tasa en «Ajustes avanzados» y repita el análisis.'
          : `${entero(u.en_banda_inferior)} ${operaciones} ${banda}. No hay una acumulación inusual.`,
    })
  }
  if (r.redondeo) {
    const { proporcion, esperada, multiplo, alerta } = r.redondeo
    lista.push({
      clave: 'redondeo',
      titulo: 'Montos redondos',
      estado: alerta ? 'alerta' : 'normal',
      guia: alerta ? GUIA.redondeo : undefined,
      detalle: `El ${porcentaje(proporcion)} son múltiplos de ${entero(multiplo)}; lo habitual es cerca del ${porcentaje(esperada)}.`,
    })
  }
  return lista.sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado])
}

/** Por qué se señaló una operación, sin repetir lo que otro motivo ya dice con más detalle. */
export function motivosOperacion({ motivos }: OperacionSenalada): string[] {
  const hay = (senal: string) => motivos.some((m) => m.senal === senal)
  return motivos.flatMap((m) => {
    switch (m.senal) {
      case 'umbral':
        return `Justo por debajo de «${m.umbral}»`
      case 'redondeo':
        return 'Monto redondo'
      case 'primeros_dos_digitos':
        return `Empieza por ${m.digito}`
      case 'primer_digito':
        return hay('primeros_dos_digitos') ? [] : `Empieza por ${m.digito}`
      case 'segundo_digito':
        return hay('primeros_dos_digitos') ? [] : `Su segundo dígito es ${m.digito}`
      case 'ultimos_dos_digitos':
        return hay('redondeo') ? [] : `Termina en ${textoDigito(m.senal, m.digito ?? 0)}, sin contar céntimos`
    }
  })
}

/** Presentación de la lista. null: no hay nada que mostrar porque tampoco hubo señales. */
export function resumenSenaladas(r: ResultadoAnalisis): string | null {
  const lista = r.operaciones_senaladas
  if (!lista) {
    return revisiones(r).some((x) => x.estado === 'alerta')
      ? 'Este análisis se hizo antes de que existiera esta lista. Repítalo con el mismo archivo para verla.'
      : null
  }
  if (lista.length === 0) {
    return revisiones(r).some((x) => x.estado === 'alerta')
      ? 'Lo raro está en el conjunto: ninguna operación destaca por sí sola.'
      : null
  }
  const total = r.total_senaladas
  const cuantas = total === 1 ? '1 operación coincide con alguna señal.' : `${entero(total)} operaciones coinciden con alguna señal.`
  const cuales = total > lista.length ? ` Estas son las ${entero(lista.length)} que conviene ver primero.` : ''
  const mayoria =
    total > r.total_recibidas / 2 ? ' Son más de la mitad: lo raro está en el conjunto, no en unas pocas operaciones.' : ''
  return `${cuantas}${cuales}${mayoria}`
}
