import { useLiveQuery } from 'dexie-react-hooks'
import { listarEntradasDoCofre, obterEstadoDoCofre } from '@/db/repositories/cofre-repository'

/**
 * Estado do Cofre e, quando desbloqueado, suas entradas. A chave vem sempre do banco (guardada
 * até "Bloquear"), então vale em todas as abas e nunca sobra chave de um cofre antigo.
 */
export function useCofre() {
  const estado = useLiveQuery(obterEstadoDoCofre, [])
  const chave = estado?.chave ?? null
  const entradas = useLiveQuery(async () => (chave ? listarEntradasDoCofre(chave) : []), [chave])

  return {
    isCarregandoConfiguracao: estado === undefined,
    hasCofreConfigurado: estado?.hasConfiguracao ?? false,
    isDesbloqueado: chave !== null,
    chaveMestra: chave,
    entradas: entradas ?? [],
    isCarregandoEntradas: chave !== null && entradas === undefined,
  }
}
