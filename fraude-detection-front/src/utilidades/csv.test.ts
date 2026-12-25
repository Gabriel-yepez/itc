import assert from 'node:assert/strict'
import { test } from 'node:test'

import { detectarFormato, dividirFila, leerMuestra } from './csv.ts'

const bytes = (texto: string) => new TextEncoder().encode(texto).buffer as ArrayBuffer
const formato = (texto: string) => detectarFormato(leerMuestra(bytes(texto))!.lineas)

test('extracto venezolano: punto y coma, coma decimal y dd/mm/aaaa', () => {
  assert.deepEqual(formato('fecha;monto;canal\n15/03/2024;1.234,56;Pago Móvil\n'), {
    delimitador: ';',
    separador_decimal: ',',
    formato_fecha: '%d/%m/%Y',
    columnaMonto: 'monto',
  })
})

test('extracto en inglés: coma, punto decimal, fecha ISO y montos entre comillas', () => {
  assert.deepEqual(formato('Date,Monto,fecha\nx,"1,234.56",2024-03-15\n'), {
    delimitador: ',',
    separador_decimal: '.',
    formato_fecha: '%Y-%m-%d',
    columnaMonto: 'Monto',
  })
})

test('"1.234" es ambiguo: decide el resto de la columna', () => {
  assert.equal(formato('monto\n1.234\n1.234.567\n').separador_decimal, ',')
  assert.equal(formato('monto\n1.234\n8.5\n').separador_decimal, '.')
  assert.equal(formato('monto\n1.234\n').separador_decimal, ',')
  assert.equal(formato('monto\nBs. 500\n').separador_decimal, ',')
})

test('propone una columna parecida si ninguna se llama monto', () => {
  assert.equal(formato('ref;Importe Bs;saldo\n1;20,00;30,00\n').columnaMonto, 'Importe Bs')
  assert.equal(formato('ref;saldo\n1;20,00\n').columnaMonto, null)
})

test('una sola columna con decimales de coma no se confunde con dos columnas', () => {
  assert.equal(formato('monto\n12,50\n13,75\n').delimitador, ';')
})

test('reconoce la codificación clásica de Excel y cuenta las operaciones', () => {
  const latin1 = Uint8Array.from('canal;monto\nPago Móvil;1,00\nBiopago;2,00', (c) => c.charCodeAt(0))
  const muestra = leerMuestra(latin1.buffer)!
  assert.equal(muestra.codificacion, 'latin-1')
  assert.equal(muestra.lineas[1], 'Pago Móvil;1,00')
  assert.equal(muestra.filas, 2)
})

test('quita la marca BOM del primer encabezado e ignora el salto final', () => {
  const muestra = leerMuestra(bytes('\uFEFFmonto\r\n1,00\r\n'))!
  assert.deepEqual([muestra.lineas[0], muestra.filas, muestra.codificacion], ['monto', 1, 'utf-8-sig'])
})

test('rechaza lo que no es texto (un Excel renombrado, UTF-16)', () => {
  assert.equal(leerMuestra(Uint8Array.from([0x50, 0x4b, 3, 4, 0, 0]).buffer), null)
  assert.equal(leerMuestra(new ArrayBuffer(0)), null)
})

test('divide respetando comillas', () => {
  assert.deepEqual(dividirFila('a,"b, ""c""",d', ','), ['a', 'b, "c"', 'd'])
})

test('al elegir otra columna de montos se vuelve a detectar su separador decimal', () => {
  const { lineas } = leerMuestra(bytes('ref,bruto\nA1,3090.33\nA2,12.86\n'))!
  assert.equal(detectarFormato(lineas).columnaMonto, null)
  assert.equal(detectarFormato(lineas, { columnaMonto: 'bruto' }).separador_decimal, '.')
})

test('al corregir el delimitador se releen las columnas', () => {
  const { lineas } = leerMuestra(bytes('a;b;c|monto\n1;2;3|8.50\n'))!
  assert.deepEqual(detectarFormato(lineas, { delimitador: '|' }), {
    delimitador: '|',
    separador_decimal: '.',
    formato_fecha: '%d/%m/%Y',
    columnaMonto: 'monto',
  })
})
