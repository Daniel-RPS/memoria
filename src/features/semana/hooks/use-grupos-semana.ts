import { createContext, useContext, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { listarSeriesEDatasDosCards } from '@/db/repositories/group-repository'
import type { DataLocal } from '@/db/types'
import {
  chaveCardSemana,
  definirTodosCardsNaSemana,
  podarEstadosDeCards,
  resolveGroupExpanded,
} from '@/domain/grupos-semana'
import { atualizarCardsDaSemana, useCardsDaSemana } from '@/hooks/cards-da-semana'

export interface CardIdentificado {
  serieId: string
  data: DataLocal
}

export interface GruposSemanaContexto {
  isAberto: (serieId: string, data: DataLocal) => boolean
  handleAlternar: (serieId: string, data: DataLocal) => void
  handleAbrir: (serieId: string, data: DataLocal) => void
  isTudoAberto: boolean
  isTudoRecolhido: boolean
  handleExpandirTudo: () => void
  handleRecolherTudo: () => void
}

export const ContextoGruposSemana = createContext<GruposSemanaContexto | null>(null)

/**
 * Estado aberto/recolhido dos cards na Semana, por card (série + data):
 * a escolha do usuário fica salva no navegador e vale entre visitas, semanas e dias;
 * sem escolha, vale o padrão (aberto só hoje). A transferência de grupo grava "recolhido" no card
 * de destino (`recolherGruposTransferidos`). A abertura automática ao soltar um item num card
 * recolhido vale só nesta visita e não é gravada.
 */
export function useGruposSemana(
  cards: CardIdentificado[],
  hoje: DataLocal,
  busca = '',
): GruposSemanaContexto {
  const salvos = useCardsDaSemana()
  const [automaticos, setAutomaticos] = useState<Record<string, boolean>>({})
  const [estadoDaBusca, setEstadoDaBusca] = useState({
    busca,
    abertos: {} as Record<string, boolean>,
  })
  if (estadoDaBusca.busca !== busca) setEstadoDaBusca({ busca, abertos: {} })
  const cardsExistentes = useLiveQuery(() => listarSeriesEDatasDosCards(), [])

  // Esquece as escolhas de cards que não existem mais.
  useEffect(() => {
    if (cardsExistentes) {
      atualizarCardsDaSemana((atuais) => podarEstadosDeCards(atuais, cardsExistentes))
    }
  }, [cardsExistentes])

  const isAberto = (serieId: string, data: DataLocal) => {
    const chave = chaveCardSemana(serieId, data)
    if (busca) return estadoDaBusca.abertos[chave] ?? true
    return automaticos[chave] ?? resolveGroupExpanded(salvos[chave], data, hoje)
  }

  /** Grava a escolha do usuário e descarta a abertura automática desses cards. */
  function gravarEscolha(novos: Record<string, boolean>) {
    if (busca) {
      setEstadoDaBusca((estado) => ({ busca, abertos: { ...estado.abertos, ...novos } }))
      return
    }
    atualizarCardsDaSemana((atuais) => ({ ...atuais, ...novos }))
    setAutomaticos((atuais) => {
      const restantes = { ...atuais }
      for (const chave of Object.keys(novos)) delete restantes[chave]
      return restantes
    })
  }

  const handleAlternar = (serieId: string, data: DataLocal) => {
    gravarEscolha({ [chaveCardSemana(serieId, data)]: !isAberto(serieId, data) })
  }

  const handleAbrir = (serieId: string, data: DataLocal) => {
    if (busca) {
      gravarEscolha({ [chaveCardSemana(serieId, data)]: true })
      return
    }
    setAutomaticos((atuais) => ({ ...atuais, [chaveCardSemana(serieId, data)]: true }))
  }

  const handleExpandirTudo = () => gravarEscolha(definirTodosCardsNaSemana(cards, true))
  const handleRecolherTudo = () => gravarEscolha(definirTodosCardsNaSemana(cards, false))

  const totalCards = cards.length
  const totalAbertos = cards.filter((card) => isAberto(card.serieId, card.data)).length

  return {
    isAberto,
    handleAlternar,
    handleAbrir,
    isTudoAberto: totalCards > 0 && totalAbertos === totalCards,
    isTudoRecolhido: totalAbertos === 0,
    handleExpandirTudo,
    handleRecolherTudo,
  }
}

/** Estado de um card de grupo na Semana. */
export function useGrupoNaSemana(serieId: string, data: DataLocal) {
  const contexto = useContext(ContextoGruposSemana)
  return {
    isAberto: contexto ? contexto.isAberto(serieId, data) : true,
    handleAlternar: () => contexto?.handleAlternar(serieId, data),
    isRecolhivel: contexto !== null,
  }
}
