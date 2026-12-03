import { db } from '@/db/database'
import type { DataLocal, GroupItem, Subtask, Task, TimeSession } from '@/db/types'
import { identidadeDaSubetapa } from '@/domain/subetapas'
import { alvosForaDeHoje, fimDaSessaoNaVirada } from '@/domain/andamento'
import { agora } from '@/db/repositories/ordenacao'
import {
  abrirSessoesParaAlvos,
  fecharSessoesAbertasDe,
  listarSessoesAbertasDe,
  restaurarSessoes,
} from '@/domain/tempo'
import {
  camposDeAndamento,
  isEmAndamento,
  podeEstarEmAndamento,
  SEM_ANDAMENTO,
  type CamposDeAndamento,
} from '@/lib/andamento'

/** Tarefas soltas e itens de grupo a marcar (ou desmarcar) como em andamento. */
export interface AlvosDeAndamento {
  tarefas?: string[]
  itens?: string[]
}

/** A marca que cada registro tinha antes: é o que o "Desfazer" devolve. */
export interface AndamentoAnterior {
  tarefas: ({ id: string } & CamposDeAndamento)[]
  itens: ({ id: string } & CamposDeAndamento)[]
  sessoesCriadas?: string[]
  sessoesFechadas?: TimeSession[]
}

function existentes<T>(lista: (T | undefined)[]) {
  return lista.filter((registro): registro is T => registro !== undefined)
}

function anterior({ id, emAndamento, emAndamentoDesde }: Task | GroupItem) {
  return { id, emAndamento, emAndamentoDesde }
}

const TABELAS_DE_ANDAMENTO = [db.tasks, db.groupItems, db.groupCards, db.groupSeries, db.sessions]

/**
 * Marca como em andamento (só o que está pendente) ou tira a marca. Quem já estava como pedido
 * não muda nem entra no resultado. Devolve a marca de antes dos que mudaram.
 */
export async function definirAndamento(
  alvos: AlvosDeAndamento,
  isMarcar: boolean,
  /** Ao parar: fim de cada sessão aberta (a virada do dia fecha às 23:59:59). */
  fimDaSessao?: (sessao: TimeSession) => string,
): Promise<AndamentoAnterior> {
  return db.transaction('rw', TABELAS_DE_ANDAMENTO, async () => {
    const [tarefas, itens] = await Promise.all([
      db.tasks.bulkGet(alvos.tarefas ?? []),
      db.groupItems.bulkGet(alvos.itens ?? []),
    ])
    const momento = agora()
    const campos = isMarcar ? camposDeAndamento(momento) : SEM_ANDAMENTO
    const muda = (registro: Task | GroupItem) =>
      isMarcar
        ? podeEstarEmAndamento(registro) && !isEmAndamento(registro)
        : isEmAndamento(registro)
    const tarefasMudadas = existentes(tarefas).filter(muda)
    const itensMudados = existentes(itens).filter(muda)
    await Promise.all([
      ...tarefasMudadas.map((tarefa) =>
        db.tasks.update(tarefa.id, { ...campos, atualizadoEm: momento }),
      ),
      ...itensMudados.map((item) =>
        db.groupItems.update(item.id, { ...campos, atualizadoEm: momento }),
      ),
    ])
    const sessoesCriadas = isMarcar
      ? (
          await abrirSessoesParaAlvos(
            tarefasMudadas.map((t) => ({ ...t, ...campos })),
            itensMudados.map((i) => ({ ...i, ...campos })),
            momento,
          )
        ).map((s) => s.id)
      : undefined
    const sessoesFechadas = !isMarcar
      ? await fecharSessoesAbertasDe(
          {
            tarefas: tarefasMudadas.map((t) => t.id),
            itens: itensMudados.map((i) => i.id),
            cadeias: itensMudados.map((i) => i.cadeiaId),
          },
          momento,
          fimDaSessao,
        )
      : undefined
    return {
      tarefas: tarefasMudadas.map(anterior),
      itens: itensMudados.map(anterior),
      ...(sessoesCriadas ? { sessoesCriadas } : {}),
      ...(sessoesFechadas ? { sessoesFechadas } : {}),
    }
  })
}

/** Devolve a cada registro a marca que tinha (o "Desfazer" de marcar e de parar). */
export async function restaurarAndamento(anteriores: AndamentoAnterior) {
  const momento = agora()
  await db.transaction('rw', [db.tasks, db.groupItems, db.sessions], async () => {
    await Promise.all([
      ...anteriores.tarefas.map(({ id, ...marca }) =>
        db.tasks.update(id, { ...marca, atualizadoEm: momento }),
      ),
      ...anteriores.itens.map(({ id, ...marca }) =>
        db.groupItems.update(id, { ...marca, atualizadoEm: momento }),
      ),
    ])
    await restaurarSessoes({ criadas: anteriores.sessoesCriadas })
    // Outra subetapa pode ter sido ligada ou parada depois: não reabre a que já tem sucessora e
    // acerta a marca do dono pelo que ficou aberto.
    for (const sessao of anteriores.sessoesFechadas ?? []) {
      const donoId = sessao.itemId ?? sessao.tarefaId
      const abertas = donoId ? await listarSessoesAbertasDe(donoId) : []
      const isConflito = abertas.some(
        (a) => !a.subetapaId || !sessao.subetapaId || a.subetapaId === sessao.subetapaId,
      )
      if (!isConflito) await restaurarSessoes({ fechadas: [sessao] })
    }
    for (const { id } of [...anteriores.tarefas, ...anteriores.itens]) {
      const abertas = await listarSessoesAbertasDe(id)
      const dono = (await db.tasks.get(id)) ?? (await db.groupItems.get(id))
      if (!dono || isEmAndamento(dono) === abertas.length > 0) continue
      const campos =
        abertas.length > 0
          ? camposDeAndamento(abertas.map((s) => s.inicio).sort()[0])
          : SEM_ANDAMENTO
      await db.tasks.update(id, { ...campos, atualizadoEm: momento })
      await db.groupItems.update(id, { ...campos, atualizadoEm: momento })
    }
  })
}

/**
 * Liga ou para o tempo de uma subetapa; várias da mesma tarefa podem rodar juntas, cada uma com
 * a sua sessão. Quem fica "em andamento" é o dono: ligar a primeira fecha a sessão geral no mesmo
 * instante, sem mudar a marca (nem a posição na tela), e ele só sai quando a última parar.
 */
export async function definirAndamentoDaSubetapa(
  subetapaId: string,
  isMarcar: boolean,
): Promise<AndamentoAnterior> {
  const nada: AndamentoAnterior = { tarefas: [], itens: [] }
  return db.transaction('rw', [...TABELAS_DE_ANDAMENTO, db.subtasks], async () => {
    const subetapa = await db.subtasks.get(subetapaId)
    if (!subetapa) return nada
    const tarefa = await db.tasks.get(subetapa.taskId)
    const item = tarefa ? undefined : await db.groupItems.get(subetapa.taskId)
    const dono = tarefa ?? item
    if (!dono) return nada
    const chave = identidadeDaSubetapa(subetapa)
    const abertas = await listarSessoesAbertasDe(dono.id)
    const isLigada = abertas.some((s) => s.subetapaId === chave)
    const resultado = {
      tarefas: tarefa ? [anterior(tarefa)] : [],
      itens: item ? [anterior(item)] : [],
    }
    const momento = agora()

    if (!isMarcar) {
      if (!isLigada) return nada
      return { ...resultado, sessoesFechadas: await pararSeSubetapaLigada(subetapa, momento) }
    }
    if (subetapa.concluida || !podeEstarEmAndamento(dono) || isLigada) return nada

    const gerais = abertas.filter((s) => !s.subetapaId)
    await db.sessions.bulkPut(gerais.map((s) => ({ ...s, fim: momento, atualizadoEm: momento })))
    const campos = isEmAndamento(dono) ? {} : camposDeAndamento(momento)
    if (tarefa) await db.tasks.update(dono.id, { ...campos, atualizadoEm: momento })
    else await db.groupItems.update(dono.id, { ...campos, atualizadoEm: momento })
    const novo = { ...dono, emAndamentoDesde: momento }
    const criadas = await abrirSessoesParaAlvos(
      tarefa ? [novo as Task] : [],
      item ? [novo as GroupItem] : [],
      momento,
      chave,
    )
    return { ...resultado, sessoesCriadas: criadas.map((s) => s.id), sessoesFechadas: gerais }
  })
}

/**
 * Fecha só a sessão desta subetapa (parar, concluir ou excluir) e tira o dono do andamento se não
 * sobrou nenhuma aberta. Chamar dentro da transação (tasks, groupItems, sessions). Devolve as
 * sessões como eram, para o Desfazer.
 */
export async function pararSeSubetapaLigada(
  subetapa: Pick<Subtask, 'id' | 'origemId' | 'taskId'>,
  momento: string,
): Promise<TimeSession[]> {
  const chave = identidadeDaSubetapa(subetapa)
  const abertas = await listarSessoesAbertasDe(subetapa.taskId)
  const daSubetapa = abertas.filter((s) => s.subetapaId === chave)
  if (daSubetapa.length === 0) return []
  await db.sessions.bulkPut(daSubetapa.map((s) => ({ ...s, fim: momento, atualizadoEm: momento })))
  if (daSubetapa.length === abertas.length) {
    await db.tasks.update(subetapa.taskId, { ...SEM_ANDAMENTO, atualizadoEm: momento })
    await db.groupItems.update(subetapa.taskId, { ...SEM_ANDAMENTO, atualizadoEm: momento })
  }
  return daSubetapa
}

/** Quantos registros o resultado alterou. */
export function quantidadeAlterada(resultado: AndamentoAnterior) {
  return resultado.tarefas.length + resultado.itens.length
}

/**
 * Virada do dia: para o que ficou em andamento num dia que não é mais `hoje` (tarefa pelo próprio
 * dia, item pelo dia do card), pela mesma `definirAndamento`. A sessão do tempo fecha às 23:59:59
 * do dia em que começou (ou agora, se for antes).
 */
export async function pararAndamentoForaDeHoje(hoje: DataLocal) {
  const [tarefas, itens] = await Promise.all([
    db.tasks.filter((tarefa) => tarefa.emAndamento === true).toArray(),
    db.groupItems.filter((item) => item.emAndamento === true).toArray(),
  ])
  if (tarefas.length === 0 && itens.length === 0) return
  const cards = existentes(await db.groupCards.bulkGet([...new Set(itens.map((i) => i.cardId))]))
  const alvos = alvosForaDeHoje(tarefas, itens, cards, hoje)
  if (alvos.tarefas.length === 0 && alvos.itens.length === 0) return
  const momento = agora()
  await definirAndamento(alvos, false, (sessao) => fimDaSessaoNaVirada(sessao.inicio, momento))
}
