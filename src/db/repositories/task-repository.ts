import { db } from '@/db/database'
import {
  ajustarAdiamentosDasVoltas,
  registrarAdiamentos,
} from '@/db/repositories/adiamento-repository'
import { apagarLembretesDe } from '@/db/repositories/lembrete-repository'
import type { Adiamento, DataLocal, Task, TimeSession } from '@/db/types'
import { excluirAnexosDe } from '@/db/repositories/attachment-repository'
import { soltarNotasSemAlvo } from '@/db/repositories/note-repository'
import { agora, gravarNovaPosicao } from '@/db/repositories/ordenacao'
import {
  atualizarCategoriaDasSessoesDaTarefa,
  excluirSessoesDaTarefa,
  fecharSessoesAbertasDe,
  restaurarSessoes,
} from '@/domain/tempo'
import { SEM_PRIORIDADE } from '@/domain/prioridade'
import { SEM_ANDAMENTO, type CamposDeAndamento } from '@/lib/andamento'
import { somarDias } from '@/lib/datas'
import { destinoDoAdiamento, pendenciasDeOntem, planejarMovimento } from '@/lib/mover'

/** Tarefas soltas visíveis no dia (pendentes e concluídas; arquivadas ficam fora). */
export function listarTarefasDoDia(data: DataLocal) {
  return db.tasks
    .where('data')
    .equals(data)
    .filter((tarefa) => tarefa.status !== 'arquivada')
    .toArray()
}

/** Tarefas soltas visíveis de `inicio` a `fim` (inclusive). */
export function listarTarefasEntre(inicio: DataLocal, fim: DataLocal) {
  return db.tasks
    .where('data')
    .between(inicio, fim, true, true)
    .filter((tarefa) => tarefa.status !== 'arquivada')
    .toArray()
}

export interface NovaTarefa {
  titulo: string
  data: DataLocal
  categoryId?: string
}

export async function criarTarefa(dados: NovaTarefa): Promise<Task> {
  return db.transaction('rw', db.tasks, db.groupCards, async () => {
    const maiorOrdem = await maiorOrdemDoDia(dados.data)
    const momento = agora()
    const tarefa: Task = {
      id: crypto.randomUUID(),
      titulo: dados.titulo.trim(),
      data: dados.data,
      dataOriginal: dados.data,
      categoryId: dados.categoryId,
      ordem: maiorOrdem + 1,
      status: 'pendente',
      criadoEm: momento,
      atualizadoEm: momento,
    }
    await db.tasks.add(tarefa)
    return tarefa
  })
}

export async function renomearTarefa(id: string, titulo: string) {
  await db.tasks.update(id, { titulo: titulo.trim(), atualizadoEm: agora() })
}

export async function definirConclusao(id: string, concluida: boolean) {
  const momento = agora()
  await db.transaction('rw', [db.tasks, db.sessions], async () => {
    await db.tasks.update(
      id,
      concluida
        ? {
            status: 'concluida',
            concluidaEm: momento,
            concluidaPelasSubetapas: undefined,
            atualizadoEm: momento,
            ...SEM_ANDAMENTO,
            ...SEM_PRIORIDADE,
          }
        : {
            status: 'pendente',
            concluidaEm: undefined,
            concluidaPelasSubetapas: undefined,
            atualizadoEm: momento,
          },
    )
    if (concluida) {
      await fecharSessoesAbertasDe({ tarefas: [id] }, momento)
    }
  })
}

/** Define a categoria; sem `categoryId`, tira a categoria. */
export async function definirCategoria(id: string, categoria: { categoryId?: string }) {
  const momento = agora()
  await db.transaction('rw', [db.tasks, db.sessions], async () => {
    await db.tasks.update(id, {
      categoryId: categoria.categoryId,
      atualizadoEm: momento,
    })
    await atualizarCategoriaDasSessoesDaTarefa(id, categoria.categoryId, momento)
  })
}

/** Tira do calendário sem concluir. */
export async function arquivarTarefa(id: string) {
  const momento = agora()
  await db.transaction('rw', [db.tasks, db.sessions], async () => {
    await db.tasks.update(id, {
      status: 'arquivada',
      arquivadoEm: momento,
      atualizadoEm: momento,
      ...SEM_ANDAMENTO,
    })
    await fecharSessoesAbertasDe({ tarefas: [id] }, momento)
  })
}

/**
 * Exclusão definitiva, junto com subtarefas, anexos e sessões de tempo. As notas ligadas a ela
 * NÃO são apagadas: viram avulsas.
 */
export async function excluirTarefa(id: string) {
  await db.transaction(
    'rw',
    [
      db.tasks,
      db.subtasks,
      db.notes,
      db.attachments,
      db.groupSeries,
      db.groupItems,
      db.sessions,
      db.lembretes,
    ],
    async () => {
      await excluirAnexosDe([{ tipo: 'task' as const, id }])
      await apagarLembretesDe([id])
      await excluirSessoesDaTarefa(id)
      await db.subtasks.where('taskId').equals(id).delete()
      await db.tasks.delete(id)
      await soltarNotasSemAlvo([{ tipo: 'tarefa', id }])
    },
  )
}

/** Tarefas soltas e cards de grupo vistos como uma tabela só: os dois dividem a `ordem` do dia. */
export const tabelaDoDia = {
  async bulkGet(ids: string[]) {
    const [tarefas, cards] = await Promise.all([db.tasks.bulkGet(ids), db.groupCards.bulkGet(ids)])
    return ids.map((_, indice) => tarefas[indice] ?? cards[indice])
  },
  async update(id: string, mudancas: { ordem: number; atualizadoEm: string }) {
    return (await db.tasks.update(id, mudancas)) || db.groupCards.update(id, mudancas)
  },
}

/** Grava a nova posição de `idMovido` entre as tarefas soltas e cards do dia (`idsEmOrdem` já reordenado). */
export async function reordenarTarefa(idsEmOrdem: string[], idMovido: string) {
  await db.transaction('rw', db.tasks, db.groupCards, () =>
    gravarNovaPosicao(tabelaDoDia, idsEmOrdem, idMovido),
  )
}

/** Maior `ordem` do dia entre tarefas soltas e cards. */
export async function maiorOrdemDoDia(data: DataLocal, ignorar = new Set<string>()) {
  const [tarefas, cards] = await Promise.all([
    db.tasks.where('data').equals(data).toArray(),
    db.groupCards.where('data').equals(data).toArray(),
  ])
  const ordens = [...tarefas, ...cards]
    .filter((entrada) => !ignorar.has(entrada.id))
    .map((entrada) => entrada.ordem)
  return Math.max(0, ...ordens)
}

/** Onde a tarefa estava antes de mover; permite "Desfazer". */
export interface PosicaoAnterior extends CamposDeAndamento {
  id: string
  data: DataLocal
  ordem: number
  sessoesFechadas?: TimeSession[]
}

export interface ResultadoMovimento {
  quantidade: number
  anteriores: PosicaoAnterior[]
  /** Adiamentos gravados (tarefas que foram para um dia posterior); o "Desfazer" os apaga. */
  adiamentos: string[]
  /** Adiamentos como eram antes de uma volta os ajustar; o "Desfazer" os regrava. */
  adiamentosAntes?: Adiamento[]
}

/**
 * Move tarefas soltas para outro dia: só troca `data` (e `ordem`, entrando no fim do dia) e
 * tira a marca de "em andamento". NUNCA copia, apaga ou altera `dataOriginal`. (Cards de grupo
 * são copiados, não movidos: ver `copiarItens` em `group-repository`.)
 */
export async function moverTarefas(ids: string[], destino: DataLocal): Promise<ResultadoMovimento> {
  return db.transaction('rw', [db.tasks, db.groupCards, db.sessions, db.adiamentos], async () => {
    const tarefas = (await db.tasks.bulkGet(ids)).filter((tarefa) => tarefa !== undefined)
    const maiorOrdem = await maiorOrdemDoDia(destino, new Set(ids))
    const movimentos = planejarMovimento(tarefas, destino, maiorOrdem)
    const porId = new Map(tarefas.map((tarefa) => [tarefa.id, tarefa]))
    const momento = agora()
    await Promise.all(
      movimentos.map(({ id, data, ordem }) =>
        db.tasks.update(id, { data, ordem, atualizadoEm: momento, ...SEM_ANDAMENTO }),
      ),
    )
    const fechadas = await fecharSessoesAbertasDe(
      { tarefas: movimentos.map(({ id }) => id) },
      momento,
    )
    const mudancasDeDia = movimentos.map(({ id, data }) => ({
      tarefaId: id,
      deData: porId.get(id)!.data,
      paraData: data,
    }))
    const adiamentosAntes = await ajustarAdiamentosDasVoltas(mudancasDeDia)
    const adiamentos = await registrarAdiamentos(mudancasDeDia, momento)
    const fechadasPorTarefa = new Map<string, TimeSession[]>()
    for (const sessao of fechadas) {
      if (!sessao.tarefaId) continue
      const lista = fechadasPorTarefa.get(sessao.tarefaId) ?? []
      lista.push(sessao)
      fechadasPorTarefa.set(sessao.tarefaId, lista)
    }
    return {
      quantidade: movimentos.length,
      adiamentos,
      ...(adiamentosAntes.length > 0 ? { adiamentosAntes } : {}),
      anteriores: movimentos.map(({ id }) => {
        const { data, ordem, emAndamento, emAndamentoDesde } = porId.get(id)!
        const sessoesFechadas = fechadasPorTarefa.get(id)
        return {
          id,
          data,
          ordem,
          emAndamento,
          emAndamentoDesde,
          ...(sessoesFechadas ? { sessoesFechadas } : {}),
        }
      }),
    }
  })
}

/** Adia pendentes um dia (ver `destinoDoAdiamento`). */
export async function adiarTarefas(ids: string[], hoje: DataLocal): Promise<ResultadoMovimento> {
  return db.transaction('rw', [db.tasks, db.groupCards, db.sessions, db.adiamentos], async () => {
    const pendentes = (await db.tasks.bulkGet(ids)).filter(
      (tarefa) => tarefa?.status === 'pendente',
    )
    const porDestino = new Map<DataLocal, string[]>()
    for (const tarefa of pendentes) {
      const destino = destinoDoAdiamento(tarefa!.data, hoje)
      porDestino.set(destino, [...(porDestino.get(destino) ?? []), tarefa!.id])
    }
    const resultado: ResultadoMovimento = { quantidade: 0, anteriores: [], adiamentos: [] }
    for (const [destino, idsDoDestino] of porDestino) {
      const parcial = await moverTarefas(idsDoDestino, destino)
      resultado.quantidade += parcial.quantidade
      resultado.anteriores.push(...parcial.anteriores)
      resultado.adiamentos.push(...parcial.adiamentos)
      if (parcial.adiamentosAntes) {
        resultado.adiamentosAntes = [
          ...(resultado.adiamentosAntes ?? []),
          ...parcial.adiamentosAntes,
        ]
      }
    }
    return resultado
  })
}

/** Desfaz um movimento, devolvendo cada tarefa ao dia e à posição em que estava. */
export async function restaurarPosicoes(anteriores: PosicaoAnterior[]) {
  const momento = agora()
  await db.transaction('rw', [db.tasks, db.sessions], async () => {
    await Promise.all(
      anteriores.map(({ id, data, ordem, emAndamento, emAndamentoDesde }) =>
        db.tasks.update(id, { data, ordem, emAndamento, emAndamentoDesde, atualizadoEm: momento }),
      ),
    )
    await restaurarSessoes({
      fechadas: anteriores.flatMap((a) => a.sessoesFechadas ?? []),
    })
  })
}

/** Tarefas soltas pendentes em dias que já passaram, da mais antiga à mais nova. */
export async function listarTarefasAtrasadas(hoje: DataLocal) {
  const tarefas = await db.tasks
    .where('data')
    .below(hoje)
    .filter((tarefa) => tarefa.status === 'pendente')
    .toArray()
  return tarefas.sort((a, b) => a.data.localeCompare(b.data) || a.ordem - b.ordem)
}

/** Tarefas soltas pendentes de ontem. */
export async function listarPendenciasDeOntem(hoje: DataLocal) {
  const deOntem = await db.tasks.where('data').equals(somarDias(hoje, -1)).toArray()
  return pendenciasDeOntem(deOntem, hoje)
}

/** Traz para o fim de hoje as tarefas soltas pendentes de ontem. */
export async function trazerPendenciasDeOntem(hoje: DataLocal): Promise<ResultadoMovimento> {
  return db.transaction('rw', [db.tasks, db.groupCards, db.sessions, db.adiamentos], async () => {
    const pendentes = await listarPendenciasDeOntem(hoje)
    return moverTarefas(
      pendentes.map((tarefa) => tarefa.id),
      hoje,
    )
  })
}

/**
 * Solta uma tarefa arrastada em `destino`, na posição em que ela aparece em
 * `idsEmOrdemNoDestino` (tarefas e cards do dia de destino, já com ela no lugar).
 * Só troca `data` e `ordem` (e tira a marca de "em andamento" se o dia mudou).
 */
export async function soltarTarefaNoDia(
  id: string,
  destino: DataLocal,
  idsEmOrdemNoDestino: string[],
) {
  await db.transaction('rw', [db.tasks, db.groupCards, db.sessions, db.adiamentos], async () => {
    const tarefa = await db.tasks.get(id)
    const momento = agora()
    const mudouDeDia = Boolean(tarefa && tarefa.data !== destino)
    await db.tasks.update(id, {
      data: destino,
      atualizadoEm: momento,
      ...(mudouDeDia && SEM_ANDAMENTO),
    })
    if (mudouDeDia && tarefa) {
      await fecharSessoesAbertasDe({ tarefas: [id] }, momento)
      const mudanca = { tarefaId: id, deData: tarefa.data, paraData: destino }
      await ajustarAdiamentosDasVoltas([mudanca])
      await registrarAdiamentos([mudanca], momento)
    }
    await gravarNovaPosicao(tabelaDoDia, idsEmOrdemNoDestino, id)
  })
}
