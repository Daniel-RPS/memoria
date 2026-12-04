import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/database'
import {
  definirAndamento,
  definirAndamentoDaSubetapa,
} from '@/db/repositories/andamento-repository'
import { exportarDados, importarDados, versaoDoBanco } from '@/db/repositories/backup-repository'
import { copiarItens, criarGrupo, criarItem } from '@/db/repositories/group-repository'
import {
  criarSubtarefas,
  definirConclusaoSubtarefa,
  excluirSubtarefa,
} from '@/db/repositories/subtask-repository'
import { adiarTarefas, criarTarefa } from '@/db/repositories/task-repository'
import {
  ajustarFimDaSessao,
  carregarDadosDeTempo,
  encontrarSessoesLongas,
  montarRelatorioDeTempo,
  somarTempoDaSubetapa,
  somarTempoDoAlvo,
} from '@/domain/tempo'
import { lerBackup } from '@/lib/backup'

const HOJE = '2026-11-04'
const AMANHA = '2026-11-05'
const MINUTO = 60_000

function as(horario: string, dia = HOJE) {
  vi.setSystemTime(new Date(`${dia}T${horario}:00-03:00`))
}

async function sessoes() {
  return (await db.sessions.toArray()).sort((a, b) => a.inicio.localeCompare(b.inicio))
}

async function tarefaComSubetapas() {
  const tarefa = await criarTarefa({ titulo: 'X', data: HOJE })
  const [um, dois, tres] = await criarSubtarefas(tarefa.id, ['um', 'dois', 'três'])
  return { tarefa, um, dois, tres }
}

async function abertas() {
  return (await sessoes()).filter((s) => s.fim === undefined)
}

async function minutosDaTarefa(id: string) {
  return somarTempoDoAlvo(await sessoes(), { tipo: 'tarefa', id }) / MINUTO
}

function ler(conteudo: unknown) {
  const lido = lerBackup(JSON.stringify(conteudo), versaoDoBanco())
  if (!lido.isValido) throw new Error(lido.mensagem)
  return lido.backup
}

describe('tempo nas subetapas', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((tabela) => tabela.clear()))
    vi.useFakeTimers({ toFake: ['Date'] })
    as('09:00')
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('várias subetapas juntas: a geral fecha, cada uma conta 1h e a tarefa também só 1h', async () => {
    const { tarefa, um, dois } = await tarefaComSubetapas()
    as('09:50')
    await definirAndamento({ tarefas: [tarefa.id] }, true)
    as('10:00')
    await definirAndamentoDaSubetapa(um.id, true)
    await definirAndamentoDaSubetapa(dois.id, true)
    expect((await abertas()).map((s) => s.subetapaId).sort()).toEqual([um.id, dois.id].sort())
    expect((await sessoes()).find((s) => !s.subetapaId)?.fim).toBe(new Date().toISOString())

    as('11:00')
    await definirAndamentoDaSubetapa(um.id, false)
    expect((await db.tasks.get(tarefa.id))?.emAndamento).toBe(true)
    expect((await db.tasks.get(tarefa.id))?.emAndamentoDesde).toBe(
      new Date(`${HOJE}T09:50:00-03:00`).toISOString(),
    )
    await definirAndamentoDaSubetapa(dois.id, false)
    expect((await db.tasks.get(tarefa.id))?.emAndamento).toBeUndefined()

    expect(await minutosDaTarefa(tarefa.id)).toBe(70)
    expect(somarTempoDaSubetapa(await sessoes(), um.id) / MINUTO).toBe(60)
    expect(somarTempoDaSubetapa(await sessoes(), dois.id) / MINUTO).toBe(60)

    const relatorio = montarRelatorioDeTempo(await carregarDadosDeTempo(), { tipo: 'hoje' }, HOJE)
    expect(relatorio.tempoTotalMs / MINUTO).toBe(70)
    expect(relatorio.tarefas[0].tempoTotalMs / MINUTO).toBe(70)
    expect(relatorio.porCategoria[0].tempoMs / MINUTO).toBe(70)
    expect(relatorio.tarefas[0].isSimultaneo).toBe(true)
  })

  it('"Parar andamento" da tarefa e adiar fecham todas as sessões abertas', async () => {
    const { tarefa, um, dois } = await tarefaComSubetapas()
    const ligarAsDuas = async () => {
      await definirAndamentoDaSubetapa(um.id, true)
      await definirAndamentoDaSubetapa(dois.id, true)
      expect(await abertas()).toHaveLength(2)
    }
    await ligarAsDuas()
    await definirAndamento({ tarefas: [tarefa.id] }, false)
    expect(await abertas()).toHaveLength(0)

    await ligarAsDuas()
    await adiarTarefas([tarefa.id], HOJE)
    expect(await abertas()).toHaveLength(0)
  })

  it('o aviso de sessão longa é um por tarefa e "Ajustar" fecha todas', async () => {
    const { tarefa, um, dois } = await tarefaComSubetapas()
    await definirAndamentoDaSubetapa(um.id, true)
    as('09:30')
    await definirAndamentoDaSubetapa(dois.id, true)
    as('14:00')
    const avisos = encontrarSessoesLongas(await carregarDadosDeTempo())
    expect(avisos).toHaveLength(1)
    expect(avisos[0].duracaoMs / MINUTO).toBe(300)

    await ajustarFimDaSessao(avisos[0].sessaoId, new Date(`${HOJE}T10:00:00-03:00`).toISOString())
    expect(await abertas()).toHaveLength(0)
    expect((await db.tasks.get(tarefa.id))?.emAndamento).toBeUndefined()
    expect(await minutosDaTarefa(tarefa.id)).toBe(60)
  })

  it('concluir a subetapa ligada fecha só a dela; adiar e a conclusão automática fecham tudo', async () => {
    const { tarefa, um, dois, tres } = await tarefaComSubetapas()
    const marca = async () => (await db.tasks.get(tarefa.id))?.emAndamento

    await definirAndamentoDaSubetapa(um.id, true)
    await definirAndamentoDaSubetapa(dois.id, true)
    await definirConclusaoSubtarefa(um.id, true)
    expect((await abertas()).map((s) => s.subetapaId)).toEqual([dois.id])
    expect(await marca()).toBe(true)

    await definirConclusaoSubtarefa(tres.id, true)
    expect(await abertas()).toHaveLength(1)
    // A última pendente conclui a tarefa; o Desfazer reabre a sessão.
    const resultado = await definirConclusaoSubtarefa(dois.id, true)
    expect(resultado.efeito).toBe('concluiu')
    expect(await abertas()).toHaveLength(0)
    await resultado.desfazer()
    expect(await abertas()).toHaveLength(1)
    expect(await marca()).toBe(true)
  })

  it('o item levado a outro dia soma o tempo anterior na subetapa levada', async () => {
    const card = await criarGrupo({ titulo: 'G', data: HOJE })
    const item = await criarItem(card.id, 'Item')
    const [original] = await criarSubtarefas(item.id, ['um'])
    await definirAndamentoDaSubetapa(original.id, true)
    as('09:20')
    await copiarItens([item.id], AMANHA)
    expect((await sessoes())[0].fim).toBeDefined()

    // A subetapa pendente vai para a cópia (mesmo registro); o tempo já contado continua dela.
    const levada = (await db.subtasks.get(original.id))!
    expect(levada.taskId).not.toBe(item.id)
    as('09:00', AMANHA)
    await definirAndamentoDaSubetapa(levada.id, true)
    as('09:10', AMANHA)
    await definirAndamentoDaSubetapa(levada.id, false)
    expect(somarTempoDaSubetapa(await sessoes(), original.id) / MINUTO).toBe(30)
  })

  it('excluir a subetapa com tempo vira tempo geral e o total não muda', async () => {
    const { tarefa, um } = await tarefaComSubetapas()
    await definirAndamentoDaSubetapa(um.id, true)
    as('09:15')
    await excluirSubtarefa(um.id)

    const [sessao] = await sessoes()
    expect(sessao.subetapaId).toBeUndefined()
    expect(sessao.fim).toBeDefined()
    expect((await db.tasks.get(tarefa.id))?.emAndamento).toBeUndefined()
    expect(await minutosDaTarefa(tarefa.id)).toBe(15)
  })

  it('backup leva e traz o vínculo; o antigo entra como tempo geral', async () => {
    const { um } = await tarefaComSubetapas()
    await db.subtasks.update(um.id, { origemId: 'primeira' })
    await definirAndamentoDaSubetapa(um.id, true)

    const backup = await exportarDados()
    await Promise.all(db.tables.map((tabela) => tabela.clear()))
    await importarDados(ler(backup))
    expect((await sessoes())[0].subetapaId).toBe('primeira')
    expect((await db.subtasks.get(um.id))?.origemId).toBe('primeira')

    const antigo = JSON.parse(JSON.stringify(backup))
    antigo.formato = 20
    antigo.versaoBanco = 19
    delete antigo.tabelas.sessions[0].subetapaId
    await importarDados(ler(antigo))
    expect((await sessoes())[0].subetapaId).toBeUndefined()
  })
})
