import assert from 'node:assert/strict'
import test from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { loginConAuthGuard } from '../src/lib/authGuardLogin.ts'
import { mensajeToast } from '../src/lib/erroresUi.ts'

// Cliente real de Supabase con la red simulada: el error que llega a
// loginConAuthGuard es el mismo FunctionsHttpError que ve el navegador.
function clienteQueResponde(fetchFalso: typeof fetch) {
  return createClient('https://ejemplo.supabase.co', 'anon', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: fetchFalso },
  })
}

function respuesta(status: number, cuerpo: string): typeof fetch {
  return async () => new Response(cuerpo, { status, headers: { 'content-type': 'application/json' } })
}

async function mensajeDeLogin(fetchFalso: typeof fetch) {
  try {
    await loginConAuthGuard(clienteQueResponde(fetchFalso), 'ana@ejemplo.com', 'x')
  } catch (err) {
    return mensajeToast(err)
  }
  throw new Error('se esperaba que el login fallara')
}

test('credenciales inválidas: dice que el correo o la contraseña no son correctos', async () => {
  const cuerpo = JSON.stringify({ error: 'GC-AUTH-001: credenciales inválidas' })
  assert.deepEqual(await mensajeDeLogin(respuesta(401, cuerpo)), {
    titulo: 'Correo o contraseña incorrectos.',
    descripcion: 'GC-AUTH-041',
  })
})

test('demasiados intentos: pide esperar unos minutos', async () => {
  const cuerpo = JSON.stringify({ error: 'GC-AUTH-040: demasiados intentos de inicio de sesión' })
  assert.deepEqual(await mensajeDeLogin(respuesta(429, cuerpo)), {
    titulo: 'Demasiados intentos. Probá de nuevo en unos minutos.',
    descripcion: 'GC-AUTH-040',
  })
})

test('falla del servidor sin código GC: no muestra el texto técnico en inglés', async () => {
  assert.deepEqual(await mensajeDeLogin(respuesta(500, 'Internal Server Error')), {
    titulo: 'No se pudo completar la autenticación.',
    descripcion: 'GC-AUTH-014',
  })
})

test('sin conexión: no muestra el texto técnico en inglés', async () => {
  const sinRed: typeof fetch = async () => {
    throw new TypeError('Failed to fetch')
  }
  assert.deepEqual(await mensajeDeLogin(sinRed), {
    titulo: 'No se pudo completar la autenticación.',
    descripcion: 'GC-AUTH-014',
  })
})
