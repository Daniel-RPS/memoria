import { createContext, useContext } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/database'
import { resumirSessoes, type ResumoDasSessoes } from '@/domain/tempo'

export interface TempoDasSubetapas extends ResumoDasSessoes {
  /** Só no dia de hoje dá para ligar uma subetapa (mesma regra da tarefa). */
  isHoje: boolean
}

/** Só o Dia fornece: na Semana fica `null` e as subetapas não mostram tempo nem andamento. */
export const ContextoTempoSubetapas = createContext<TempoDasSubetapas | null>(null)

export function useTempoDasSubetapas() {
  return useContext(ContextoTempoSubetapas)
}

/** Valor do contexto para a tela de um dia. */
export function useResumoDasSessoes(isHoje: boolean): TempoDasSubetapas | null {
  const resumo = useLiveQuery(async () => resumirSessoes(await db.sessions.toArray()), [])
  return resumo ? { ...resumo, isHoje } : null
}
