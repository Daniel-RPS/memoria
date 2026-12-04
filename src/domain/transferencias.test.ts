import { describe, expect, it } from 'vitest'
import type { Adiamento, GroupCard, GroupItem, Subtask } from '@/db/types'
import { ajustarAdiamentosAoVoltar } from '@/domain/adiamentos'
import {
  ajustarCadeiaAoVoltar,
  classificarMovimento,
  separarSubetapasPendentes,
} from '@/domain/transferencias'
import {
  aplicarMudancas,
  planejarLevarItens,
  planejarLimpezaDeVoltas,
  type EstadoDosGrupos,
} from '@/lib/mover-grupos'

const MOMENTO = '2026-12-04T12:00:00.000Z'
const SERIE = { id: 'poose', titulo: 'Simulador POOSE', criadoEm: MOMENTO, atualizadoEm: MOMENTO }
const D05 = '2026-12-05'
const D09 = '2026-12-09'
const D10 = '2026-12-10'
const D11 = '2026-12-11'

function card(id: string, data: string, extras: Partial<GroupCard> = {}): GroupCard {
  return {
    id,
    seriesId: 'poose',
    data,
    ordem: 1,
    arquivado: false,
    criadoEm: MOMENTO,
    atualizadoEm: MOMENTO,
    ...extras,
  }
}

function item(id: string, cardId: string, extras: Partial<GroupItem> = {}): GroupItem {
  return {
    id,
    cardId,
    titulo: id,
    ordem: 1,
    status: 'pendente',
    dataOriginal: D05,
    cadeiaId: 'tarefa',
    criadoEm: MOMENTO,
    atualizadoEm: MOMENTO,
    ...extras,
  }
}

function subetapa(id: string, taskId: string, concluida: boolean, ordem: number): Subtask {
  return { id, taskId, titulo: id, concluida, ordem, criadoEm: MOMENTO, atualizadoEm: MOMENTO }
}

let contador = 0
function levar(estado: EstadoDosGrupos, ids: string[], destino: string) {
  const plano = planejarLevarItens(estado, ids, destino, {
    momento: MOMENTO,
    novoId: () => `novo-${++contador}`,
    maiorOrdemDoDestino: 0,
  })
  return aplicarMudancas(estado, plano.mudancas)
}

const dataDoCard = (estado: EstadoDosGrupos, cardId?: string) =>
  estado.cards.find((c) => c.id === cardId)?.data
const itensDoDia = (estado: EstadoDosGrupos, data: string) =>
  estado.itens.filter((i) => dataDoCard(estado, i.cardId) === data)
const vivoDe = (estado: EstadoDosGrupos) => estado.itens.find((i) => i.status === 'pendente')!

describe('classificarMovimento e ajustarCadeiaAoVoltar', () => {
  it('posterior = adiar; anterior = voltar; mesmo dia = ficar', () => {
    expect(classificarMovimento(D05, D09)).toBe('adiar')
    expect(classificarMovimento(D11, D09)).toBe('voltar')
    expect(classificarMovimento(D09, D09)).toBe('ficar')
  })

  it('marcador no dia da nova data ou depois some; o de antes fica', () => {
    const marcadores = [
      { id: 'a', data: D05 },
      { id: 'b', data: D09 },
      { id: 'c', data: D10 },
    ]
    expect(ajustarCadeiaAoVoltar(marcadores, D09)).toEqual({ apagar: ['b', 'c'], manter: ['a'] })
  })
})

describe('VOLTAR não deixa histórico', () => {
  const inicial = (): EstadoDosGrupos => ({
    series: [SERIE],
    cards: [card('c05', D05)],
    itens: [item('tarefa', 'c05')],
  })

  it('05 → 11 → 09: 11 sem marcador; o marcador de 05 aponta para 09', () => {
    const ida = levar(inicial(), ['tarefa'], D11)
    const estado = levar(ida, [vivoDe(ida).id], D09)

    expect(estado.cards.some((c) => c.data === D11)).toBe(false)
    const marcador = estado.itens.find((i) => i.id === 'tarefa')!
    expect(marcador.status).toBe('transferido')
    expect(dataDoCard(estado, marcador.transferidoParaCardId)).toBe(D09)
    expect(itensDoDia(estado, D09).map((i) => [i.status, i.origemItemId])).toEqual([
      ['pendente', 'tarefa'],
    ])
  })

  it('05 → 11 → 05: nenhum marcador; a tarefa está viva em 05', () => {
    const ida = levar(inicial(), ['tarefa'], D11)
    const estado = levar(ida, [vivoDe(ida).id], D05)

    expect(estado.itens).toHaveLength(1)
    expect(estado.itens[0]).toMatchObject({ id: 'tarefa', status: 'pendente', cardId: 'c05' })
    expect(estado.itens[0].transferidoParaCardId).toBeUndefined()
    expect(estado.cards.map((c) => c.id)).toEqual(['c05'])
  })

  it('card de origem que fica vazio pela volta é removido; card já vazio antes não é tocado', () => {
    const ida = levar(
      { ...inicial(), cards: [card('c05', D05), card('vazio', D10)] },
      ['tarefa'],
      D11,
    )
    const estado = levar(ida, [vivoDe(ida).id], D09)

    expect(estado.cards.map((c) => c.data).sort()).toEqual([D05, D09, D10])
    expect(estado.cards.find((c) => c.id === 'vazio')).toEqual(card('vazio', D10))
  })

  it('a volta traz a tarefa inteira (feitas e pendentes)', () => {
    const comSubetapas: EstadoDosGrupos = {
      ...inicial(),
      subtarefas: [subetapa('feita', 'tarefa', true, 1), subetapa('falta', 'tarefa', false, 2)],
    }
    const ida = levar(comSubetapas, ['tarefa'], D11)
    const estado = levar(ida, [vivoDe(ida).id], D05)

    expect(estado.subtarefas?.map((s) => [s.id, s.taskId, s.concluida])).toEqual([
      ['feita', 'tarefa', true],
      ['falta', 'tarefa', false],
    ])
  })

  it('tarefa solta: os adiamentos da cadeia seguem a mesma regra', () => {
    const registro: Adiamento = { id: 'r', tarefaId: 't', deData: D05, paraData: D11, em: MOMENTO }
    expect(ajustarAdiamentosAoVoltar([registro], D09)).toEqual({
      apagar: [],
      gravar: [{ ...registro, paraData: D09 }],
    })
    expect(ajustarAdiamentosAoVoltar([registro], D05)).toEqual({ apagar: ['r'], gravar: [] })
  })
})

describe('limpeza das voltas antigas', () => {
  // Como ficou o banco antes da regra: 05 → 11 e depois 11 → 09 deixou um marcador em 11.
  const antigo = (): EstadoDosGrupos => ({
    series: [SERIE],
    cards: [card('c05', D05), card('c11', D11, { criadoPorTransferencia: true }), card('c09', D09)],
    itens: [
      item('tarefa', 'c05', { status: 'transferido', transferidoParaCardId: 'c11' }),
      item('em11', 'c11', {
        status: 'transferido',
        transferidoParaCardId: 'c09',
        origemItemId: 'tarefa',
      }),
      item('em09', 'c09', { origemItemId: 'em11' }),
    ],
  })
  const contexto = { momento: MOMENTO, novoId: () => 'nunca', maiorOrdemDoDestino: 0 }

  it('apaga o marcador com destino anterior ao próprio dia e religa a cadeia', () => {
    const limpeza = planejarLimpezaDeVoltas(antigo(), contexto)
    const estado = aplicarMudancas(antigo(), limpeza)

    expect(limpeza).toMatchObject({ marcadoresApagados: 1, cardsApagados: 1 })
    expect(estado.cards.map((c) => c.id).sort()).toEqual(['c05', 'c09'])
    expect(estado.itens.find((i) => i.id === 'tarefa')?.transferidoParaCardId).toBe('c09')
    expect(estado.itens.find((i) => i.id === 'em09')?.origemItemId).toBe('tarefa')
  })

  it('rodar duas vezes dá o mesmo resultado', () => {
    const uma = aplicarMudancas(antigo(), planejarLimpezaDeVoltas(antigo(), contexto))
    const segunda = planejarLimpezaDeVoltas(uma, contexto)

    expect(segunda).toMatchObject({ marcadoresApagados: 0, cardsApagados: 0 })
    expect(aplicarMudancas(uma, segunda)).toEqual(uma)
  })
})

describe('ADIAR leva só o pendente', () => {
  it('5 subetapas feitas + 1 pendente: destino com 1 (0/1); origem com as 5 feitas', () => {
    const feitas = [1, 2, 3, 4, 5].map((n) => subetapa(`feita-${n}`, 'config', true, n))
    const pendente = subetapa('3.1.1', 'config', false, 6)
    const estado = levar(
      {
        series: [SERIE],
        cards: [card('c04', '2026-12-04')],
        itens: [item('config', 'c04')],
        subtarefas: [...feitas, pendente],
      },
      ['config'],
      D05,
    )

    const copia = itensDoDia(estado, D05)[0]
    const doDestino = estado.subtarefas!.filter((s) => s.taskId === copia.id)
    expect(doDestino.map((s) => [s.id, s.concluida, s.ordem])).toEqual([['3.1.1', false, 6]])
    const daOrigem = estado.subtarefas!.filter((s) => s.taskId === 'config')
    expect(daOrigem.map((s) => s.id)).toEqual(feitas.map((s) => s.id))
    expect(estado.itens.find((i) => i.id === 'config')?.status).toBe('transferido')
  })

  it('separarSubetapasPendentes: tudo feito não leva nada; nada feito leva tudo', () => {
    const feita = { concluida: true }
    const falta = { concluida: false }
    expect(separarSubetapasPendentes([feita, feita]).levar).toEqual([])
    expect(separarSubetapasPendentes([falta, falta]).levar).toHaveLength(2)
  })
})
