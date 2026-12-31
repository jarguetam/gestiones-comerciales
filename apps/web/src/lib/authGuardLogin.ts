import type { SupabaseClient } from '@supabase/supabase-js'
import { extraerCodigoGc, mensajeErrorEdge } from './erroresUi.ts'

type AuthGuardOk = {
  session?: {
    access_token: string
    refresh_token: string
  }
  requires_mfa?: boolean
  error?: string
}

/**
 * supabase-js resume todo fallo de la función como «Edge Function returned a
 * non-2xx status code»; el motivo real viene en el cuerpo de la respuesta.
 */
async function mensajeErrorLogin(error: unknown): Promise<string> {
  const mensaje = await mensajeErrorEdge(error)
  const codigo = extraerCodigoGc(mensaje)
  // En el resto de la app GC-AUTH-001 significa «sin sesión»; aquí son credenciales inválidas.
  if (codigo === 'GC-AUTH-001') return 'GC-AUTH-041: correo o contraseña incorrectos'
  return codigo ? mensaje : 'GC-AUTH-014: no se pudo completar la autenticación'
}

/** Inicia sesión vía Edge auth-guard (rate limit + auditoría). */
export async function loginConAuthGuard(
  supabase: SupabaseClient,
  email: string,
  password: string,
): Promise<{ requiresMfa: boolean }> {
  const { data, error } = await supabase.functions.invoke('auth-guard', {
    body: { email, password },
  })
  if (error) throw new Error(await mensajeErrorLogin(error))
  const payload = data as AuthGuardOk | null
  if (!payload) throw new Error('GC-AUTH-012: respuesta vacía del guard')
  if (payload.error) throw new Error(payload.error)
  if (payload.session) {
    const { error: sessionError } = await supabase.auth.setSession({
      access_token: payload.session.access_token,
      refresh_token: payload.session.refresh_token,
    })
    if (sessionError) throw sessionError
  }
  return { requiresMfa: Boolean(payload.requires_mfa) }
}
