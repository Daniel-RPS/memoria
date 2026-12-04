import type { DataLocal } from '@/db/types'
import { chaveCardSemana } from '@/domain/grupos-semana'

/**
 * Regra pura do estado aberto/recolhido de um grupo TRANSFERIDO para outro dia (arrastar, adiar,
 * "Mover para outro dia…", seleção, trazer pendências de ontem): o card de destino (criado ou o
 * que já existia e recebeu os itens) chega recolhido. É a única vez em que o app grava um estado
 * que o usuário não escolheu; depois disso vale de novo só a escolha dele. O card de origem não
 * muda. Estados por card são `${serieId}:${data}` → aberto (Semana e exceção por card do Dia).
 */

export interface CardTransferido {
  serieId: string
  data: DataLocal
}

/** Estado salvo por card; ausente = sem escolha (vale o padrão da tela). */
export type EstadosDosCards = Record<string, boolean>

/** Valores de antes da transferência, para o "Desfazer" (undefined = não havia estado salvo). */
export type EstadosAntesDaTransferencia = Record<string, boolean | undefined>

/**
 * Cards de destino de uma transferência de grupos: um por série e dia de destino, sem os que
 * ficariam no mesmo dia (não é transferência).
 */
export function destinosDaTransferencia(
  cardsLevados: Array<{ seriesId: string; data: DataLocal }>,
  destinoDe: (dataDoCard: DataLocal) => DataLocal,
): CardTransferido[] {
  const destinos = new Map<string, CardTransferido>()
  for (const card of cardsLevados) {
    const data = destinoDe(card.data)
    if (data === card.data) continue
    destinos.set(chaveCardSemana(card.seriesId, data), { serieId: card.seriesId, data })
  }
  return [...destinos.values()]
}

/** Grava "recolhido" nos cards de destino; devolve o mesmo objeto se nada mudou. */
export function estadoAposTransferencia(
  estados: EstadosDosCards,
  destinos: CardTransferido[],
): EstadosDosCards {
  const chaves = destinos.map((card) => chaveCardSemana(card.serieId, card.data))
  if (chaves.every((chave) => estados[chave] === false)) return estados
  const novos = { ...estados }
  for (const chave of chaves) novos[chave] = false
  return novos
}

/** O que os cards de destino tinham salvo antes da transferência. */
export function estadoAntesDaTransferencia(
  estados: EstadosDosCards,
  destinos: CardTransferido[],
): EstadosAntesDaTransferencia {
  return Object.fromEntries(
    destinos.map((card) => {
      const chave = chaveCardSemana(card.serieId, card.data)
      return [chave, estados[chave]]
    }),
  )
}

/** Desfazer: os cards de destino voltam ao que tinham salvo (sem estado salvo = apaga a chave). */
export function estadoAoDesfazerTransferencia(
  estados: EstadosDosCards,
  antes: EstadosAntesDaTransferencia,
): EstadosDosCards {
  const chaves = Object.keys(antes)
  if (chaves.every((chave) => estados[chave] === antes[chave])) return estados
  const novos = { ...estados }
  for (const chave of chaves) {
    const valor = antes[chave]
    if (valor === undefined) delete novos[chave]
    else novos[chave] = valor
  }
  return novos
}

/**
 * Dia: o grupo é lembrado pela série, mas o card que chegou por transferência tem um estado
 * próprio (série + data) que vale antes do da série até o usuário abrir ou fechar o card.
 */
export function isGrupoAbertoNoDia(estadoDoCard: boolean | undefined, isSerieAberta: boolean) {
  return estadoDoCard ?? isSerieAberta
}
