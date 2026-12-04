import type { Adiamento, DataLocal } from '@/db/types'
import { ajustarCadeiaAoVoltar } from '@/domain/transferencias'

/**
 * Adiamentos de uma tarefa que VOLTOU para `novaData` (`ajustarCadeiaAoVoltar`): os de um dia
 * >= `novaData` somem; os de antes que apontavam para depois passam a apontar para `novaData`.
 */
export function ajustarAdiamentosAoVoltar(
  registros: Adiamento[],
  novaData: DataLocal,
): { apagar: string[]; gravar: Adiamento[] } {
  const ajuste = ajustarCadeiaAoVoltar(
    registros.map((registro) => ({ id: registro.id, data: registro.deData })),
    novaData,
  )
  const manter = new Set(ajuste.manter)
  return {
    apagar: ajuste.apagar,
    gravar: registros
      .filter((registro) => manter.has(registro.id) && registro.paraData > novaData)
      .map((registro) => ({ ...registro, paraData: novaData })),
  }
}

/** Uma tarefa solta que mudou (ou vai mudar) de dia. */
export interface MudancaDeDia {
  tarefaId: string
  deData: DataLocal
  paraData: DataLocal
}

/**
 * Registros de adiamento das mudanças: só as que vão para um dia POSTERIOR (datas `YYYY-MM-DD`
 * comparam como texto). Mudança para o mesmo dia ou para trás não gera registro.
 */
export function registrosDeAdiamento(
  mudancas: MudancaDeDia[],
  momento: string,
  novoId: () => string,
): Adiamento[] {
  return mudancas
    .filter((mudanca) => mudanca.paraData > mudanca.deData)
    .map((mudanca) => ({
      id: novoId(),
      tarefaId: mudanca.tarefaId,
      deData: mudanca.deData,
      paraData: mudanca.paraData,
      em: momento,
    }))
}
