import { horarioDe } from '@/domain/horario'
import type { DataLocal, GroupCard, GroupItem, GroupSeries, Subtask } from '@/db/types'
import { prioridadeDe } from '@/domain/prioridade'
import {
  ajustarCadeiaAoVoltar,
  classificarMovimento,
  juntarSubetapas,
  separarSubetapasPendentes,
} from '@/domain/transferencias'

/**
 * Regras de levar itens de grupo para outro dia, sem banco: recebem o estado dos registros
 * envolvidos e devolvem as mudanças. O repositório só lê o estado, grava as mudanças numa
 * transação e guarda o inverso para o "Desfazer".
 */

/**
 * Registros que a movimentação pode ler ou mudar: TODOS os cards das séries envolvidas (para
 * saber se uma série esvaziou), os itens deles e os das cadeias `origemItemId` dos levados, mais
 * as subetapas desses itens (sem elas, a cópia sai sem subetapas).
 */
export interface EstadoDosGrupos {
  series: GroupSeries[]
  cards: GroupCard[]
  itens: GroupItem[]
  subtarefas?: Subtask[]
}

/** O que gravar (`put`) e o que apagar, por tabela. */
export interface MudancasDosGrupos {
  gravar: { cards: GroupCard[]; itens: GroupItem[]; series: GroupSeries[]; subtarefas: Subtask[] }
  apagar: { cards: string[]; itens: string[]; series: string[]; subtarefas: string[] }
}

export interface PlanoDeLevar {
  mudancas: MudancasDosGrupos
  /** Itens que passaram a estar pendentes no destino (cópias novas + reativados). */
  itensLevados: number
}

export interface ContextoDeLevar {
  /** Momento gravado em `criadoEm`/`atualizadoEm`. */
  momento: string
  /** Gera os ids dos registros novos (no app, `crypto.randomUUID`). */
  novoId: () => string
  /** Maior `ordem` entre tarefas soltas e cards do destino (card novo entra no fim). */
  maiorOrdemDoDestino: number
}

/** Só item pendente ou feito conta como item "de verdade" no card. */
function isItemReal(item: GroupItem) {
  return item.status === 'pendente' || item.status === 'concluido'
}

/** Mudanças vazias. */
export function semMudancas(): MudancasDosGrupos {
  return {
    gravar: { cards: [], itens: [], series: [], subtarefas: [] },
    apagar: { cards: [], itens: [], series: [], subtarefas: [] },
  }
}

/**
 * Leva os itens pendentes de `ids` para `destino`, numa operação só (`classificarMovimento`):
 * - ADIAR (dia posterior): copia para o card da MESMA série no destino (mescla se existir, cria
 *   se não), na ordem de origem; a cópia leva só as subetapas pendentes e o original fica como
 *   `transferido` com as feitas. Se a cadeia já tem um ancestral transferido no destino (dado
 *   antigo), ele volta a pendente e a cópia some.
 * - VOLTAR (dia anterior): correção, sem marcador (`voltarItem`).
 * Card criado por transferência que perde itens e fica sem nenhum pendente ou feito é apagado
 * (e a série, se ficar sem card).
 */
export function planejarLevarItens(
  estado: EstadoDosGrupos,
  ids: string[],
  destino: DataLocal,
  contexto: ContextoDeLevar,
): PlanoDeLevar {
  const plano = novoPlanejador(estado, contexto)
  const aLevar = [...new Set(ids)]
    .map((id) => plano.itens.get(id))
    .filter((item): item is GroupItem => {
      const card = item && plano.cardDe(item)
      return item?.status === 'pendente' && card !== undefined && card.data !== destino
    })
    .sort((a, b) => {
      const dataA = plano.cardDe(a)!.data
      const dataB = plano.cardDe(b)!.data
      return dataA === dataB ? a.ordem - b.ordem : dataA.localeCompare(dataB)
    })
  for (const item of aLevar) {
    if (classificarMovimento(plano.cardDe(item)!.data, destino) === 'voltar') {
      plano.voltarItem(item, destino)
    } else {
      plano.adiarItem(item, destino)
    }
  }
  return { itensLevados: aLevar.length, mudancas: plano.finalizar() }
}

/**
 * Limpeza dos marcadores deixados por voltas antigas (antes da regra de VOLTAR): marcador cujo
 * próximo elo da cadeia está num dia ANTERIOR ao dele é tratado como a volta que foi
 * (`voltarItem` no próximo elo): some com os outros marcadores >= aquele dia, a cadeia é
 * religada e o card que ficar vazio por isso é removido. Idempotente.
 */
export function planejarLimpezaDeVoltas(
  estado: EstadoDosGrupos,
  contexto: ContextoDeLevar,
): MudancasDosGrupos & { marcadoresApagados: number; cardsApagados: number } {
  const plano = novoPlanejador(estado, contexto)
  for (;;) {
    const volta = [...plano.itens.values()]
      .filter((item) => item.status === 'transferido')
      .flatMap((marcador) => {
        const filho = [...plano.itens.values()].find((i) => i.origemItemId === marcador.id)
        const dataDoFilho = filho && plano.cardDe(filho)?.data
        const dataDoMarcador = plano.cardDe(marcador)?.data
        return filho && dataDoFilho && dataDoMarcador && dataDoFilho < dataDoMarcador
          ? [{ filho, data: dataDoFilho }]
          : []
      })[0]
    if (!volta) break
    plano.voltarItem(volta.filho, volta.data)
  }
  const mudancas = plano.finalizar()
  return {
    ...mudancas,
    marcadoresApagados: estado.itens.filter(
      (item) => item.status === 'transferido' && mudancas.apagar.itens.includes(item.id),
    ).length,
    cardsApagados: mudancas.apagar.cards.length,
  }
}

/** Estado em memória de uma movimentação e as operações sobre ele. */
function novoPlanejador(estado: EstadoDosGrupos, contexto: ContextoDeLevar) {
  const { momento, novoId } = contexto
  const cards = new Map(estado.cards.map((card) => [card.id, { ...card }]))
  const itens = new Map(estado.itens.map((item) => [item.id, { ...item }]))
  const subetapas = new Map((estado.subtarefas ?? []).map((s) => [s.id, { ...s }]))
  const cardsMudados = new Set<string>()
  const itensMudados = new Set<string>()
  const itensApagados = new Set<string>()
  const subetapasMudadas = new Set<string>()
  /** Cards que perderam itens apagados: candidatos a card fantasma. */
  const cardsQuePerderam = new Set<string>()
  /** Cards que perderam itens numa VOLTA: removidos se ficarem sem nenhum item. */
  const cardsDaVolta = new Set<string>()
  const maiorOrdemDoDia = new Map<DataLocal, number>()

  const cardDe = (item: GroupItem) => cards.get(item.cardId)
  const dataDe = (item: GroupItem) => cardDe(item)?.data ?? ''
  const subetapasDe = (donoId: string) =>
    [...subetapas.values()].filter((subetapa) => subetapa.taskId === donoId)
  const mudarItem = (item: GroupItem, campos: Partial<GroupItem>) => {
    Object.assign(item, campos, { atualizadoEm: momento })
    itensMudados.add(item.id)
  }
  const mudarSubetapa = (subetapa: Subtask) => {
    subetapas.set(subetapa.id, subetapa)
    subetapasMudadas.add(subetapa.id)
  }
  const tirarAndamento = (item: GroupItem) => {
    delete item.emAndamento
    delete item.emAndamentoDesde
  }

  /** A tarefa volta inteira: as subetapas de `deIds` passam para `paraId`, sem repetir. */
  function passarSubetapas(deIds: string[], paraId: string) {
    const chegando = deIds.flatMap(subetapasDe)
    const { gravar, apagar } = juntarSubetapas(subetapasDe(paraId), chegando, paraId, momento)
    for (const subetapa of gravar) mudarSubetapa(subetapa)
    for (const id of apagar) {
      subetapas.delete(id)
      subetapasMudadas.delete(id)
    }
  }

  function apagarItem(item: GroupItem, motivo: 'fantasma' | 'volta' = 'fantasma') {
    itens.delete(item.id)
    itensApagados.add(item.id)
    itensMudados.delete(item.id)
    // As subetapas que ainda são dele somem com ele.
    for (const subetapa of subetapasDe(item.id)) {
      subetapas.delete(subetapa.id)
      subetapasMudadas.delete(subetapa.id)
    }
    ;(motivo === 'volta' ? cardsDaVolta : cardsQuePerderam).add(item.cardId)
  }

  /**
   * Tira um item transferido da cadeia sem quebrá-la: o pai passa a apontar para o card do
   * filho e o filho passa a vir do pai.
   */
  function apagarDaCadeia(item: GroupItem) {
    const pai = item.origemItemId ? itens.get(item.origemItemId) : undefined
    const filho = [...itens.values()].find((outro) => outro.origemItemId === item.id)
    if (filho) mudarItem(filho, { origemItemId: pai?.id })
    if (pai?.status === 'transferido' && filho) {
      mudarItem(pai, { transferidoParaCardId: filho.cardId })
    }
    apagarItem(item)
  }

  /** Marcadores (transferidos) acima do item na cadeia `origemItemId`, do primeiro ao pai. */
  function marcadoresAcima(item: GroupItem) {
    const marcadores: GroupItem[] = []
    const vistos = new Set([item.id])
    let atual = item
    while (atual.origemItemId && !vistos.has(atual.origemItemId)) {
      const pai = itens.get(atual.origemItemId)
      if (!pai || pai.status !== 'transferido') break
      vistos.add(pai.id)
      marcadores.unshift(pai)
      atual = pai
    }
    return marcadores
  }

  function reabrirCard(card: GroupCard) {
    if (!card.arquivado) return
    Object.assign(card, { arquivado: false, arquivadoEm: undefined, atualizadoEm: momento })
    cardsMudados.add(card.id)
  }

  /** Card da série no dia: o que existe (reaberto se arquivado) ou um novo. */
  function cardDoDia(seriesId: string, data: DataLocal) {
    const existente = [...cards.values()].find(
      (card) => card.seriesId === seriesId && card.data === data,
    )
    if (existente) {
      reabrirCard(existente)
      return existente
    }
    const ordem = (maiorOrdemDoDia.get(data) ?? contexto.maiorOrdemDoDestino) + 1
    maiorOrdemDoDia.set(data, ordem)
    const card: GroupCard = {
      id: novoId(),
      seriesId,
      data,
      ordem,
      arquivado: false,
      criadoPorTransferencia: true,
      criadoEm: momento,
      atualizadoEm: momento,
    }
    cards.set(card.id, card)
    cardsMudados.add(card.id)
    return card
  }

  const maiorOrdemDoCard = (cardId: string) =>
    Math.max(0, ...[...itens.values()].filter((i) => i.cardId === cardId).map((i) => i.ordem))

  /** ADIAR: cópia no destino com as subetapas pendentes; o original vira marcador. */
  function adiarItem(item: GroupItem, destino: DataLocal) {
    const marcadores = marcadoresAcima(item)
    const noDestino = marcadores.findLastIndex((m) => dataDe(m) === destino)
    if (noDestino >= 0) {
      // Dado antigo: a cadeia já passou pelo destino. Reativa lá e apaga as paradas.
      const ancestral = marcadores[noDestino]
      const paradas = marcadores.slice(noDestino + 1)
      mudarItem(ancestral, { status: 'pendente', transferidoParaCardId: undefined })
      reabrirCard(cardDe(ancestral)!)
      passarSubetapas([item.id, ...paradas.map((p) => p.id)], ancestral.id)
      apagarItem(item)
      for (const parada of paradas) apagarItem(parada)
      return
    }
    const alvo = cardDoDia(cardDe(item)!.seriesId, destino)
    const copia: GroupItem = {
      id: novoId(),
      cardId: alvo.id,
      titulo: item.titulo,
      ordem: maiorOrdemDoCard(alvo.id) + 1,
      status: 'pendente',
      origemItemId: item.id,
      cadeiaId: item.cadeiaId,
      dataOriginal: item.dataOriginal,
      ...prioridadeDe(item),
      ...horarioDe(item),
      criadoEm: momento,
      atualizadoEm: momento,
    }
    itens.set(copia.id, copia)
    itensMudados.add(copia.id)
    // Só o pendente vai (mesmo id e ordem); o feito fica no dia em que foi feito.
    for (const subetapa of separarSubetapasPendentes(subetapasDe(item.id)).levar) {
      mudarSubetapa({ ...subetapa, taskId: copia.id, atualizadoEm: momento })
    }
    // O original vira registro do dia: sem andamento e sem prioridade (que vai com a cópia).
    mudarItem(item, { status: 'transferido', transferidoParaCardId: alvo.id })
    tirarAndamento(item)
    delete item.prioridade
    delete item.prioridadeDesde
  }

  /**
   * VOLTAR `vivo` para `novaData` (`ajustarCadeiaAoVoltar`): os marcadores da cadeia em dia >=
   * `novaData` somem (as subetapas deles vêm junto: a tarefa volta inteira); se um deles está
   * no próprio dia, ele é que volta a pendente. Os de antes são religados para a nova data.
   */
  function voltarItem(vivo: GroupItem, novaData: DataLocal) {
    const marcadores = marcadoresAcima(vivo)
    const ajuste = ajustarCadeiaAoVoltar(
      marcadores.map((m) => ({ id: m.id, data: dataDe(m) })),
      novaData,
    )
    const apagar = new Set(ajuste.apagar)
    const isMudandoDeDia = dataDe(vivo) !== novaData
    const noDia = isMudandoDeDia
      ? marcadores.findLast((m) => apagar.has(m.id) && dataDe(m) === novaData)
      : undefined
    const apagados = marcadores.filter((m) => apagar.has(m.id) && m !== noDia)
    let final = vivo
    if (noDia) {
      mudarItem(noDia, { status: 'pendente', transferidoParaCardId: undefined })
      reabrirCard(cardDe(noDia)!)
      passarSubetapas([vivo.id, ...apagados.map((m) => m.id)], noDia.id)
      apagarItem(vivo, 'volta')
      final = noDia
    } else {
      passarSubetapas(
        apagados.map((m) => m.id),
        vivo.id,
      )
      if (isMudandoDeDia) {
        const alvo = cardDoDia(cardDe(vivo)!.seriesId, novaData)
        cardsDaVolta.add(vivo.cardId)
        mudarItem(vivo, { cardId: alvo.id, ordem: maiorOrdemDoCard(alvo.id) + 1 })
        tirarAndamento(vivo)
      }
    }
    for (const marcador of apagados) apagarItem(marcador, 'volta')
    const elos = [...marcadores.filter((m) => !apagar.has(m.id)), final]
    elos.forEach((elo, indice) => {
      const pai = elos[indice - 1]
      if (elo.origemItemId !== pai?.id) mudarItem(elo, { origemItemId: pai?.id })
      if (pai && pai.transferidoParaCardId !== elo.cardId) {
        mudarItem(pai, { transferidoParaCardId: elo.cardId })
      }
    })
  }

  function finalizar(): MudancasDosGrupos {
    const cardsApagados = new Set<string>()
    // Card fantasma: criado por transferência, perdeu itens e não tem mais nenhum real.
    for (const cardId of cardsQuePerderam) {
      const card = cards.get(cardId)
      if (!card?.criadoPorTransferencia) continue
      const restantes = [...itens.values()].filter((item) => item.cardId === cardId)
      if (restantes.some(isItemReal)) continue
      for (const item of restantes) {
        if (item.status === 'transferido') apagarDaCadeia(item)
        else apagarItem(item)
      }
      cards.delete(cardId)
      cardsMudados.delete(cardId)
      cardsApagados.add(cardId)
    }
    // Card que ficou sem nenhum item (nem vivo nem marcador) por causa de uma volta.
    for (const cardId of cardsDaVolta) {
      if (!cards.has(cardId) || [...itens.values()].some((item) => item.cardId === cardId)) continue
      cards.delete(cardId)
      cardsMudados.delete(cardId)
      cardsApagados.add(cardId)
    }
    // Etiqueta "transferido para" não pode apontar para card que sumiu.
    for (const item of itens.values()) {
      if (item.transferidoParaCardId && cardsApagados.has(item.transferidoParaCardId)) {
        mudarItem(item, { transferidoParaCardId: undefined })
      }
    }
    // O estado traz todos os cards de cada série envolvida, então dá para saber se ela esvaziou.
    const seriesApagadas = [
      ...new Set(estado.cards.filter((c) => cardsApagados.has(c.id)).map((c) => c.seriesId)),
    ].filter((seriesId) => ![...cards.values()].some((card) => card.seriesId === seriesId))

    return {
      gravar: {
        cards: [...cardsMudados].map((id) => cards.get(id)!),
        itens: [...itensMudados].filter((id) => itens.has(id)).map((id) => itens.get(id)!),
        series: [],
        subtarefas: [...subetapasMudadas]
          .filter((id) => subetapas.has(id))
          .map((id) => subetapas.get(id)!),
      },
      apagar: {
        cards: [...cardsApagados].filter((id) => estado.cards.some((card) => card.id === id)),
        itens: [...itensApagados].filter((id) => estado.itens.some((item) => item.id === id)),
        series: seriesApagadas,
        subtarefas: (estado.subtarefas ?? [])
          .filter((subetapa) => !subetapas.has(subetapa.id))
          .map((subetapa) => subetapa.id),
      },
    }
  }

  return { itens, cardDe, adiarItem, voltarItem, finalizar }
}

/**
 * Mudanças que voltam ao `estado` de antes: o que foi gravado volta à versão anterior (ou é
 * apagado, se era novo) e o que foi apagado é regravado.
 */
export function inverterMudancas(
  estado: EstadoDosGrupos,
  mudancas: MudancasDosGrupos,
): MudancasDosGrupos {
  const inverso = semMudancas()
  const reverter = <T extends { id: string }>(
    antes: T[],
    gravados: T[],
    apagados: string[],
    gravar: T[],
    apagar: string[],
  ) => {
    const porId = new Map(antes.map((registro) => [registro.id, registro]))
    for (const registro of gravados) {
      const anterior = porId.get(registro.id)
      if (anterior) gravar.push(anterior)
      else apagar.push(registro.id)
    }
    for (const id of apagados) {
      const anterior = porId.get(id)
      if (anterior) gravar.push(anterior)
    }
  }
  reverter(
    estado.cards,
    mudancas.gravar.cards,
    mudancas.apagar.cards,
    inverso.gravar.cards,
    inverso.apagar.cards,
  )
  reverter(
    estado.itens,
    mudancas.gravar.itens,
    mudancas.apagar.itens,
    inverso.gravar.itens,
    inverso.apagar.itens,
  )
  reverter(
    estado.series,
    mudancas.gravar.series,
    mudancas.apagar.series,
    inverso.gravar.series,
    inverso.apagar.series,
  )
  reverter(
    estado.subtarefas ?? [],
    mudancas.gravar.subtarefas,
    mudancas.apagar.subtarefas,
    inverso.gravar.subtarefas,
    inverso.apagar.subtarefas,
  )
  return inverso
}

/** O estado depois das mudanças (para encadear movimentações sem banco). */
export function aplicarMudancas(
  estado: EstadoDosGrupos,
  mudancas: MudancasDosGrupos,
): EstadoDosGrupos {
  const aplicar = <T extends { id: string }>(antes: T[], gravar: T[], apagar: string[]) => {
    const porId = new Map(antes.map((registro) => [registro.id, registro]))
    for (const id of apagar) porId.delete(id)
    for (const registro of gravar) porId.set(registro.id, registro)
    return [...porId.values()]
  }
  return {
    series: aplicar(estado.series, mudancas.gravar.series, mudancas.apagar.series),
    cards: aplicar(estado.cards, mudancas.gravar.cards, mudancas.apagar.cards),
    itens: aplicar(estado.itens, mudancas.gravar.itens, mudancas.apagar.itens),
    subtarefas: aplicar(
      estado.subtarefas ?? [],
      mudancas.gravar.subtarefas,
      mudancas.apagar.subtarefas,
    ),
  }
}
