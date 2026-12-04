import {
  estadoAntesDaTransferencia,
  estadoAoDesfazerTransferencia,
  estadoAposTransferencia,
  type CardTransferido,
  type EstadosAntesDaTransferencia,
} from '@/domain/grupos-transferidos'
import { atualizarCardsDaSemana } from '@/hooks/cards-da-semana'
import { atualizarLayoutDoDia } from '@/hooks/use-layout-do-dia'
import type { LayoutDoDia } from '@/lib/layout-do-dia'

function comEstadosDoDia(layout: LayoutDoDia, estadosDosCards: LayoutDoDia['estadosDosCards']) {
  return estadosDosCards === layout.estadosDosCards ? layout : { ...layout, estadosDosCards }
}

/**
 * Grava "recolhido" nos cards de destino de grupos transferidos, na Semana e no Dia (regra em
 * `estadoAposTransferencia`). Devolve o que desfaz: os cards voltam ao estado salvo de antes.
 */
export function recolherGruposTransferidos(destinos: CardTransferido[]): () => void {
  if (destinos.length === 0) return () => {}
  let antesNaSemana: EstadosAntesDaTransferencia = {}
  let antesNoDia: EstadosAntesDaTransferencia = {}
  atualizarCardsDaSemana((atual) => {
    antesNaSemana = estadoAntesDaTransferencia(atual, destinos)
    return estadoAposTransferencia(atual, destinos)
  })
  atualizarLayoutDoDia((atual) => {
    antesNoDia = estadoAntesDaTransferencia(atual.estadosDosCards, destinos)
    return comEstadosDoDia(atual, estadoAposTransferencia(atual.estadosDosCards, destinos))
  })
  return () => {
    atualizarCardsDaSemana((atual) => estadoAoDesfazerTransferencia(atual, antesNaSemana))
    atualizarLayoutDoDia((atual) =>
      comEstadosDoDia(atual, estadoAoDesfazerTransferencia(atual.estadosDosCards, antesNoDia)),
    )
  }
}
