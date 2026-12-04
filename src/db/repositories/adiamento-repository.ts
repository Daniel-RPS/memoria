import { db } from '@/db/database'
import type { Adiamento } from '@/db/types'
import {
  ajustarAdiamentosAoVoltar,
  registrosDeAdiamento,
  type MudancaDeDia,
} from '@/domain/adiamentos'
import { classificarMovimento } from '@/domain/transferencias'

/**
 * Grava os adiamentos das mudanças (só as que vão para um dia posterior) e devolve os ids, para
 * o "Desfazer" apagar. Chame dentro da transação da mudança, com `db.adiamentos` nas tabelas.
 */
export async function registrarAdiamentos(mudancas: MudancaDeDia[], momento: string) {
  const registros = registrosDeAdiamento(mudancas, momento, () => crypto.randomUUID())
  if (registros.length > 0) await db.adiamentos.bulkAdd(registros)
  return registros.map((registro) => registro.id)
}

/**
 * Nas mudanças que VOLTAM (dia anterior), ajusta a cadeia de adiamentos da tarefa
 * (`ajustarAdiamentosAoVoltar`) e devolve os registros como eram, para o "Desfazer".
 */
export async function ajustarAdiamentosDasVoltas(mudancas: MudancaDeDia[]): Promise<Adiamento[]> {
  const voltas = mudancas.filter((m) => classificarMovimento(m.deData, m.paraData) === 'voltar')
  if (voltas.length === 0) return []
  const ids = new Set(voltas.map((volta) => volta.tarefaId))
  const daTarefa = await db.adiamentos.filter((registro) => ids.has(registro.tarefaId)).toArray()
  const antes: Adiamento[] = []
  for (const volta of voltas) {
    const registros = daTarefa.filter((registro) => registro.tarefaId === volta.tarefaId)
    const { apagar, gravar } = ajustarAdiamentosAoVoltar(registros, volta.paraData)
    const tocados = new Set([...apagar, ...gravar.map((registro) => registro.id)])
    antes.push(...registros.filter((registro) => tocados.has(registro.id)))
    await db.adiamentos.bulkDelete(apagar)
    await db.adiamentos.bulkPut(gravar)
  }
  return antes
}

/** Apaga os adiamentos gravados por uma ação desfeita e devolve os que ela ajustou. */
export async function apagarAdiamentos(ids: string[] | undefined, antes?: Adiamento[]) {
  if (ids && ids.length > 0) await db.adiamentos.bulkDelete(ids)
  if (antes && antes.length > 0) await db.adiamentos.bulkPut(antes)
}
