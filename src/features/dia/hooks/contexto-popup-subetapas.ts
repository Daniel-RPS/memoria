import { createContext, useContext } from 'react'
import type { AlvoDoPopup } from '@/domain/popup-subetapas'

export interface OpcoesDoPopup {
  /** Abre já no campo "Adicionar subetapa" (vindo do menu ⋯). */
  isFocandoNova?: boolean
}

/** Só o modo Cartões do Dia fornece: abre o popup com as subetapas da tarefa ou do item. */
export const ContextoPopupSubetapas = createContext<
  (alvo: AlvoDoPopup, opcoes?: OpcoesDoPopup) => void
>(() => {})

export function useAbrirPopupSubetapas() {
  return useContext(ContextoPopupSubetapas)
}
