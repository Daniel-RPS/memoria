import { createContext, useContext } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  listarEntradasDoCofre,
  obterConfiguracaoCofre,
  type EntradaDoCofre,
} from '@/db/repositories/cofre-repository'

export interface ContextoCofreValor {
  chaveMestra: CryptoKey | null
  isDesbloqueado: boolean
  desbloquear: (chave: CryptoKey) => void
  bloquear: () => void
}

export const ContextoCofre = createContext<ContextoCofreValor | null>(null)

export function useSessaoCofre() {
  const contexto = useContext(ContextoCofre)
  if (!contexto) {
    throw new Error('useSessaoCofre deve ser usado dentro de ProvedorCofre.')
  }
  return contexto
}

/** Lê o estado de configuração do Cofre e, quando desbloqueado, suas entradas decifradas. */
export function useCofre() {
  const { chaveMestra, isDesbloqueado, desbloquear, bloquear } = useSessaoCofre()

  const configuracao = useLiveQuery(async () => (await obterConfiguracaoCofre()) ?? null, [])
  const entradas = useLiveQuery(async (): Promise<EntradaDoCofre[]> => {
    if (!chaveMestra) return []
    return listarEntradasDoCofre(chaveMestra)
  }, [chaveMestra])

  return {
    isCarregandoConfiguracao: configuracao === undefined,
    hasCofreConfigurado: configuracao !== null && configuracao !== undefined,
    isDesbloqueado,
    chaveMestra,
    entradas: entradas ?? [],
    isCarregandoEntradas: isDesbloqueado && entradas === undefined,
    desbloquear,
    bloquear,
  }
}
