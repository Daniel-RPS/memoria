import type { DataLocal, Subtask } from '@/db/types'
import { identidadeDaSubetapa } from '@/domain/subetapas'

/**
 * Regras puras de transferência entre dias, usadas por todos os caminhos (arrastar, adiar,
 * "Mover para outro dia…", seleção em lote): ADIAR deixa marcador e leva só o pendente; VOLTAR é
 * correção e não deixa histórico.
 */

/** `adiar` = data posterior; `voltar` = data anterior; `ficar` = mesmo dia. */
export type TipoDeMovimento = 'adiar' | 'voltar' | 'ficar'

/** Datas `YYYY-MM-DD` comparam como texto. */
export function classificarMovimento(dataAtual: DataLocal, dataNova: DataLocal): TipoDeMovimento {
  if (dataNova > dataAtual) return 'adiar'
  if (dataNova < dataAtual) return 'voltar'
  return 'ficar'
}

/** Um marcador da cadeia ("transferido para") e o dia em que ele está. */
export interface MarcadorDaCadeia {
  id: string
  data: DataLocal
}

export interface AjusteDaCadeia {
  /** Marcadores no dia da nova data ou depois: não houve adiamento real. */
  apagar: string[]
  /** Marcadores antes da nova data, na ordem da cadeia: ficam e são religados. */
  manter: string[]
}

/**
 * Ao VOLTAR para `novaData`: marcador cujo dia é >= `novaData` some (a tarefa está nesse dia ou
 * antes dele); o de dia anterior fica, e quem chama religa o último para a nova data.
 */
export function ajustarCadeiaAoVoltar(
  marcadores: MarcadorDaCadeia[],
  novaData: DataLocal,
): AjusteDaCadeia {
  return {
    apagar: marcadores.filter((m) => m.data >= novaData).map((m) => m.id),
    manter: marcadores.filter((m) => m.data < novaData).map((m) => m.id),
  }
}

/** ADIAR leva só as subetapas não concluídas; as feitas ficam no dia em que foram feitas. */
export function separarSubetapasPendentes<T extends Pick<Subtask, 'concluida'>>(subetapas: T[]) {
  return {
    levar: subetapas.filter((subetapa) => !subetapa.concluida),
    ficar: subetapas.filter((subetapa) => subetapa.concluida),
  }
}

/**
 * Passa subetapas para `donoId` (a tarefa volta inteira): a que já existe no dono com a mesma
 * identidade (`origemId ?? id`) não se repete, só herda o "feito"; as outras mudam de dono.
 */
export function juntarSubetapas(
  doDono: Subtask[],
  chegando: Subtask[],
  donoId: string,
  momento: string,
): { gravar: Subtask[]; apagar: string[] } {
  const porIdentidade = new Map(doDono.map((s) => [identidadeDaSubetapa(s), s]))
  const gravar = new Map<string, Subtask>()
  const apagar: string[] = []
  for (const subetapa of chegando) {
    if (subetapa.taskId === donoId) continue
    const existente = porIdentidade.get(identidadeDaSubetapa(subetapa))
    if (existente) {
      apagar.push(subetapa.id)
      if (subetapa.concluida && !existente.concluida) {
        const marcada = { ...existente, concluida: true, atualizadoEm: momento }
        porIdentidade.set(identidadeDaSubetapa(subetapa), marcada)
        gravar.set(marcada.id, marcada)
      }
      continue
    }
    const movida = { ...subetapa, taskId: donoId, atualizadoEm: momento }
    porIdentidade.set(identidadeDaSubetapa(subetapa), movida)
    gravar.set(movida.id, movida)
  }
  return { gravar: [...gravar.values()], apagar }
}
