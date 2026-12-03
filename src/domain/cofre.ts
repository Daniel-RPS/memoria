import { z } from 'zod'

const esquemaEmail = z.email()

/** Título pronto para salvar; `null` quando não há o que salvar (vazio ou igual ao atual). */
export function tituloParaSalvar(digitado: string, atual: string): string | null {
  const titulo = digitado.trim()
  return titulo === '' || titulo === atual ? null : titulo
}

/** Email pronto para salvar (vazio apaga); `null` quando não mudou. */
export function emailParaSalvar(digitado: string, atual: string): string | null {
  const email = digitado.trim()
  return email === atual ? null : email
}

/** Aviso leve de formato: não impede salvar. */
export function avisoDeEmail(email: string): string | null {
  const limpo = email.trim()
  if (limpo === '' || esquemaEmail.safeParse(limpo).success) return null
  return 'Confira o email: o formato parece incompleto.'
}
