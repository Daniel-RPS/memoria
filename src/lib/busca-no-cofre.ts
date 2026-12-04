import { normalizar } from '@/lib/procedimentos'

interface EntradaPesquisavel {
  /** Título da senha (ex.: "GitHub"). */
  origem: string
  isIlegivel: boolean
}

/**
 * Filtra as entradas do Cofre pelo título, ignorando acentos e maiúsculas.
 * Email e senha NUNCA entram na busca. Entrada ilegível não tem título, então some ao buscar.
 */
export function filtrarEntradasDoCofre<T extends EntradaPesquisavel>(
  entradas: T[],
  busca: string,
): T[] {
  const termo = normalizar(busca)
  if (!termo) return entradas
  return entradas.filter(
    (entrada) => !entrada.isIlegivel && normalizar(entrada.origem).includes(termo),
  )
}
