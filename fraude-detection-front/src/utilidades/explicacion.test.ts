import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { FrecuenciaDigito, MotivoSenalamiento, OperacionSenalada, ResultadoAnalisis, ResultadoPrueba } from '../api'
import { dictamen, digitoDestacado, leerDigito, motivosOperacion, resumenSenaladas, revisiones } from './explicacion.ts'

const digito = (d: number, exceso: boolean): FrecuenciaDigito =>
  ({ digito: d, proporcion: exceso ? 0.3 : 0.01, esperada: 0.1, atipico: true }) as FrecuenciaDigito
const prueba = (cambios: Partial<ResultadoPrueba> = {}): ResultadoPrueba =>
  ({ prueba: 'primer_digito', muestra_suficiente: true, puntos: 0, frecuencias: [], n: 500, ...cambios }) as ResultadoPrueba
const resultado = (cambios: Partial<ResultadoAnalisis> = {}): ResultadoAnalisis =>
  ({ nivel_riesgo: 'bajo', puntaje: 0, pruebas: [prueba()], umbrales: [], redondeo: null, advertencias: [], total_analizadas: 500, ...cambios }) as ResultadoAnalisis

test('un puntaje 0 por falta de datos no se presenta como resultado bueno', () => {
  const r = resultado({ pruebas: [prueba({ muestra_suficiente: false })], total_analizadas: 40 })
  assert.equal(dictamen(r, 300).concluyente, false)
  assert.match(dictamen(r, 300).detalle, /300/)
  assert.equal(revisiones(r)[0].estado, 'sin_datos')
})

test('con pocos datos pero una alerta de umbral, manda la alerta', () => {
  const r = resultado({ pruebas: [prueba({ muestra_suficiente: false })], puntaje: 20, nivel_riesgo: 'medio' })
  assert.equal(dictamen(r, 300).concluyente, true)
})

test('explica qué dígitos sobran, no los que faltan', () => {
  const r = resultado({ pruebas: [prueba({ puntos: 40, frecuencias: [digito(1, false), digito(4, true), digito(9, true)] })] })
  const [primera] = revisiones(r)
  assert.equal(primera.estado, 'alerta')
  assert.match(primera.detalle, /empiezan por 4 y 9/)
})

test('los últimos dos dígitos se escriben con cero a la izquierda', () => {
  const r = resultado({ pruebas: [prueba({ prueba: 'ultimos_dos_digitos', puntos: 5, frecuencias: [digito(0, true)] })] })
  assert.match(revisiones(r)[0].detalle, /terminan en 00/)
})

test('las alertas van primero', () => {
  const r = resultado({ pruebas: [prueba(), prueba({ prueba: 'segundo_digito', puntos: 10 })] })
  assert.deepEqual(revisiones(r).map((x) => x.estado), ['alerta', 'normal'])
})

test('un umbral que no se pudo evaluar por falta de tasa no se da por normal', () => {
  const umbral = { nombre: 'Efectivo', monto: '10000', moneda: 'USD', banda_inferior_desde: '9000', en_banda_inferior: 0, en_banda_superior: 0, alerta: false }
  const conAviso = resultado({
    umbrales: [umbral] as ResultadoAnalisis['umbrales'],
    advertencias: ["1.200 operaciones no se compararon con 'Efectivo' porque falta la tasa BCV (bolívares por dólar) de ese día."],
  })
  const estado = (r: ResultadoAnalisis) => revisiones(r).find((x) => x.clave === 'umbral-Efectivo')?.estado
  assert.equal(estado(conAviso), 'sin_datos')
  assert.equal(estado({ ...conAviso, advertencias: [] }), 'normal')
})

const frecuencia = (cambios: Partial<FrecuenciaDigito>): FrecuenciaDigito => ({
  digito: 4, observados: 180, proporcion: 0.36, esperada: 0.097, z: 19, atipico: true, ...cambios,
})

test('una barra se lee en palabras: qué montos son, cuántos hay y cuántos se esperaban', () => {
  const l = leerDigito(prueba({ n: 500 }), frecuencia({}))
  assert.equal(l.titulo, 'Montos que empiezan por 4')
  assert.equal(l.ejemplo, '4.250 o 48,00')
  assert.equal(l.comparacion, 'Hay 180 de 500 (36,0 %). En montos naturales serían cerca de 49 (9,7 %).')
  assert.equal(l.estado, 'alerta')
  assert.match(l.conclusion, /más de lo normal/)
})

test('que falten montos con un dígito no se presenta como sospechoso', () => {
  const l = leerDigito(prueba(), frecuencia({ observados: 5, proporcion: 0.01 }))
  assert.match(l.conclusion, /menos de lo normal/)
})

test('sin muestra suficiente no se concluye nada, por lejos que esté la barra', () => {
  const l = leerDigito(prueba({ n: 2, muestra_suficiente: false }), frecuencia({ observados: 1, proporcion: 0.5 }))
  assert.equal(l.estado, 'sin_datos')
  assert.match(l.comparacion, /Hay 1 de 2/)
  assert.doesNotMatch(l.conclusion, /revise/i)
})

test('dentro de lo normal', () => {
  assert.equal(leerDigito(prueba(), frecuencia({ atipico: false })).estado, 'normal')
})

test('los dos últimos dígitos conservan el cero', () => {
  const l = leerDigito(prueba({ prueba: 'ultimos_dos_digitos' }), frecuencia({ digito: 5 }))
  assert.equal(l.titulo, 'Montos que terminan en 05')
})

test('se empieza explicando el dígito que más sobra, o el primero si todo es normal', () => {
  const normal = [frecuencia({ digito: 1, atipico: false }), frecuencia({ digito: 2, atipico: false })]
  assert.equal(digitoDestacado(prueba({ frecuencias: normal })), 0)
  const raros = [frecuencia({ digito: 1, proporcion: 0.01 }), frecuencia({ digito: 2, proporcion: 0.2 }), frecuencia({ digito: 3, proporcion: 0.4 })]
  assert.equal(digitoDestacado(prueba({ frecuencias: raros })), 2)
})

test('cada alerta dice qué puede significar, qué causas normales tiene y qué hacer; lo normal no', () => {
  const nombres = ['primer_digito', 'segundo_digito', 'primeros_dos_digitos', 'ultimos_dos_digitos'] as const
  const r = resultado({
    pruebas: nombres.map((n) => prueba({ prueba: n, puntos: 10 })),
    umbrales: [{ nombre: 'Tope', monto: '10000', moneda: 'VES', banda_inferior_desde: '9000', en_banda_inferior: 9, en_banda_superior: 1, alerta: true }] as ResultadoAnalisis['umbrales'],
    redondeo: { proporcion: 0.2, esperada: 0.01, multiplo: 100, alerta: true } as ResultadoAnalisis['redondeo'],
  })
  const guias = revisiones(r).map((x) => x.guia)
  assert.equal(guias.length, 6)
  assert.ok(guias.every((g) => g?.significado && g.causasNormales && g.accion))
  assert.equal(new Set(guias.map((g) => g?.significado)).size, 6)
  assert.ok(revisiones(resultado()).every((x) => x.guia === undefined))
})

const operacion = (...motivos: Partial<MotivoSenalamiento>[]): OperacionSenalada =>
  ({ motivos: motivos.map((m) => ({ digito: null, umbral: null, ...m })) }) as OperacionSenalada

test('los motivos de una operación se leen sin repetir lo mismo dos veces', () => {
  const todas = operacion(
    { senal: 'umbral', umbral: 'Tope' }, { senal: 'redondeo' }, { senal: 'primer_digito', digito: 9 },
    { senal: 'segundo_digito', digito: 5 }, { senal: 'primeros_dos_digitos', digito: 95 }, { senal: 'ultimos_dos_digitos', digito: 0 },
  )
  assert.deepEqual(motivosOperacion(todas), ['Justo por debajo de «Tope»', 'Monto redondo', 'Empieza por 95'])
  assert.deepEqual(motivosOperacion(operacion({ senal: 'primer_digito', digito: 9 }, { senal: 'ultimos_dos_digitos', digito: 5 })), [
    'Empieza por 9', 'Termina en 05, sin contar céntimos',
  ])
})

test('la lista dice cuántas hay de verdad y si son la mayoría', () => {
  const con = (n: number, total: number) =>
    resumenSenaladas(resultado({ operaciones_senaladas: Array(n).fill(operacion()), total_senaladas: total, total_recibidas: 1000 }))
  assert.equal(con(1, 1), '1 operación coincide con alguna señal.')
  assert.equal(con(100, 250), '250 operaciones coinciden con alguna señal. Estas son las 100 que conviene ver primero.')
  assert.match(con(100, 900) ?? '', /más de la mitad/)
})

test('sin señales no hay lista; un análisis antiguo con señales explica por qué falta', () => {
  assert.equal(resumenSenaladas(resultado({ operaciones_senaladas: [] })), null)
  assert.equal(resumenSenaladas(resultado({ operaciones_senaladas: null })), null)
  const alerta = { pruebas: [prueba({ puntos: 10 })] }
  assert.match(resumenSenaladas(resultado({ ...alerta, operaciones_senaladas: null })) ?? '', /Repítalo/)
  assert.match(resumenSenaladas(resultado({ ...alerta, operaciones_senaladas: [] })) ?? '', /conjunto/)
})
