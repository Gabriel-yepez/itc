import assert from 'node:assert/strict'
import { test } from 'node:test'

import { inicialDe, nombreVisible } from './usuario.ts'

const u = (nombre_usuario: string, nombre = '') => ({ nombre_usuario, nombre })

test('sin nombre visible se usa el usuario de ingreso', () => {
  assert.equal(nombreVisible(u('admin')), 'admin')
  assert.equal(nombreVisible(u('admin', 'Ana Pérez')), 'Ana Pérez')
})

test('la inicial sale del nombre visible, en mayúscula y sin signos', () => {
  assert.equal(inicialDe(u('admin')), 'A')
  assert.equal(inicialDe(u('admin', 'ángel')), 'Á')
  assert.equal(inicialDe(u('admin', '𠮷田')), '𠮷')
  assert.equal(inicialDe(u('_.7ana')), '7')
  assert.equal(inicialDe(u('...')), '?')
})
