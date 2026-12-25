import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { UsuarioPublico } from './api'
import { idAnalisis, redireccion, tituloDe, type Ubicacion } from './rutas.ts'
import type { EstadoSesion } from './sesion/useSesion'

const activa = (cambios: Partial<UsuarioPublico> = {}): EstadoSesion => ({
  fase: 'activa',
  usuario: {
    rol: 'analista',
    debe_cambiar_contrasena: false,
    debe_configurar_segundo_factor: false,
    ...cambios,
  } as UsuarioPublico,
})
const en = (pathname: string, state: unknown = null, search = ''): Ubicacion => ({ pathname, search, state })

test('mientras se verifica la sesión no se redirige', () => {
  assert.equal(redireccion({ fase: 'verificando' }, en('/analisis/5')), null)
})

test('sin sesión se va al login recordando la página pedida', () => {
  assert.deepEqual(redireccion({ fase: 'anonima' }, en('/analisis/5', null, '?a=1')), {
    a: '/login',
    desde: '/analisis/5?a=1',
  })
  assert.equal(redireccion({ fase: 'anonima' }, en('/login')), null)
})

test('al cerrar la sesión a mano no se recuerda la página', () => {
  assert.deepEqual(redireccion({ fase: 'anonima', salida: true }, en('/analisis/5')), { a: '/login', desde: undefined })
})

test('la página pedida sobrevive a todos los pasos del ingreso', () => {
  const state = { desde: '/analisis/5' }
  assert.deepEqual(redireccion({ fase: 'segundo_factor' }, en('/login', state)), {
    a: '/login/verificacion',
    desde: '/analisis/5',
  })
  assert.deepEqual(redireccion(activa(), en('/login/verificacion', state)), { a: '/analisis/5' })
})

test('recargar en la verificación vuelve al login', () => {
  assert.deepEqual(redireccion({ fase: 'anonima' }, en('/login/verificacion')), { a: '/login', desde: undefined })
})

test('nunca se redirige fuera del sitio', () => {
  for (const ajena of ['//malo.com', '/\\malo.com', 'https://malo.com', 'javascript:alert(1)', 7]) {
    assert.deepEqual(redireccion(activa(), en('/login', { desde: ajena })), { a: '/analisis/nuevo' })
  }
  assert.deepEqual(redireccion({ fase: 'anonima' }, en('//malo.com')), { a: '/login', desde: undefined })
})

test('los pasos obligatorios no se pueden saltar y siguen el orden de la API', () => {
  const ambos = activa({ rol: 'admin', debe_cambiar_contrasena: true, debe_configurar_segundo_factor: true })
  assert.equal(redireccion(ambos, en('/auditoria'))?.a, '/cuenta/contrasena')
  assert.equal(redireccion(ambos, en('/cuenta/segundo-factor'))?.a, '/cuenta/contrasena')
  assert.equal(redireccion(ambos, en('/cuenta/contrasena')), null)
  assert.equal(redireccion(activa({ debe_configurar_segundo_factor: true }), en('/'))?.a, '/cuenta/segundo-factor')
})

test('con sesión, el inicio y las pantallas de ingreso llevan a la app', () => {
  for (const ruta of ['/', '/login', '/login/', '/cuenta/contrasena']) {
    assert.deepEqual(redireccion(activa(), en(ruta)), { a: '/analisis/nuevo' })
  }
  assert.equal(redireccion(activa(), en('/analisis/5')), null)
})

test('la auditoría es solo para administradores', () => {
  assert.deepEqual(redireccion(activa(), en('/auditoria')), { a: '/analisis' })
  assert.deepEqual(redireccion(activa(), en('/Auditoria/')), { a: '/analisis' })
  assert.equal(redireccion(activa({ rol: 'admin' }), en('/auditoria')), null)
})

test('solo se aceptan identificadores de análisis posibles', () => {
  assert.equal(idAnalisis('5'), 5)
  for (const malo of ['', '0', '05', '-1', '1.5', '1e3', 'abc', '99999999999']) assert.equal(idAnalisis(malo), null)
})

test('cada ruta tiene su título', () => {
  assert.equal(tituloDe('/analisis/5'), 'Análisis N.º 5 · Auditoría')
  assert.equal(tituloDe('/login/'), 'Iniciar sesión · Auditoría')
  assert.equal(tituloDe('/no-existe'), 'Página no encontrada · Auditoría')
})

test('el perfil es de todos los que ya completaron el ingreso', () => {
  assert.equal(redireccion(activa(), en('/perfil')), null)
  assert.equal(redireccion(activa({ rol: 'admin' }), en('/perfil')), null)
  assert.equal(redireccion(activa({ debe_cambiar_contrasena: true }), en('/perfil'))?.a, '/cuenta/contrasena')
  // Cambiar la contraseña cierra la sesión: al volver a entrar se regresa al perfil.
  assert.deepEqual(redireccion({ fase: 'anonima' }, en('/perfil')), { a: '/login', desde: '/perfil' })
  assert.equal(tituloDe('/perfil'), 'Mi perfil · Auditoría')
})

test('el panel es de cualquier usuario con la sesión lista', () => {
  assert.equal(redireccion(activa(), en('/dashboard')), null)
  assert.deepEqual(redireccion({ fase: 'anonima' }, en('/dashboard')), { a: '/login', desde: '/dashboard' })
  assert.equal(tituloDe('/dashboard'), 'Panel · Auditoría')
})
