import { createContext, useContext, useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { listarIdsDasSeries, listarSeriesEDatasDosCards } from '@/db/repositories/group-repository'
import type { DataLocal } from '@/db/types'
import { chaveCardSemana } from '@/domain/grupos-semana'
import {
  podarCardsEsquecidos,
  podarGruposEsquecidos,
  useLayoutDoDia,
} from '@/hooks/use-layout-do-dia'

/**
 * Grupos abertos e recolhidos no Dia, lembrados entre visitas pela SÉRIE do grupo. O card que
 * chegou por transferência tem estado próprio (série + data, recolhido) até o usuário abrir ou
 * fechar esse card. Grupo sem estado salvo abre recolhido. Também esquece séries e cards que
 * deixaram de existir.
 */
export function useGruposLembrados() {
  const { isGrupoAberto, handleDefinirGrupos } = useLayoutDoDia()
  const idsDasSeries = useLiveQuery(() => listarIdsDasSeries(), [])
  const cardsExistentes = useLiveQuery(() => listarSeriesEDatasDosCards(), [])

  useEffect(() => {
    if (idsDasSeries) podarGruposEsquecidos(idsDasSeries)
  }, [idsDasSeries])

  useEffect(() => {
    if (cardsExistentes) {
      podarCardsEsquecidos(cardsExistentes.map((card) => chaveCardSemana(card.serieId, card.data)))
    }
  }, [cardsExistentes])

  const isAberto = (seriesId: string, data: DataLocal) =>
    isGrupoAberto(seriesId, chaveCardSemana(seriesId, data))
  const definirTodos = (cards: Array<{ serieId: string; data: DataLocal }>, isAbrir: boolean) =>
    handleDefinirGrupos(
      cards.map((card) => card.serieId),
      isAbrir,
      cards.map((card) => chaveCardSemana(card.serieId, card.data)),
    )

  return {
    isAberto,
    handleAlternar: (seriesId: string, data: DataLocal) =>
      definirTodos([{ serieId: seriesId, data }], !isAberto(seriesId, data)),
    handleExpandirTudo: (cards: Array<{ serieId: string; data: DataLocal }>) =>
      definirTodos(cards, true),
    handleRecolherTudo: (cards: Array<{ serieId: string; data: DataLocal }>) =>
      definirTodos(cards, false),
  }
}

type GruposLembrados = ReturnType<typeof useGruposLembrados>

/** Estado dado pela tela do Dia e lido por cada cartão de grupo. */
export const ContextoGruposLembrados = createContext<GruposLembrados | null>(null)

/** Estado de um grupo: sem a tela em volta (ex.: em teste isolado), sempre aberto. */
export function useGrupoLembrado(seriesId: string, data: DataLocal) {
  const contexto = useContext(ContextoGruposLembrados)
  return {
    isAberto: contexto?.isAberto(seriesId, data) ?? true,
    handleAlternar: () => contexto?.handleAlternar(seriesId, data),
    isRecolhivel: contexto !== null,
  }
}
