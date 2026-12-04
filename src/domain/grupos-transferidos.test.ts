import { describe, expect, it } from 'vitest'
import { chaveCardSemana, resolveGroupExpanded } from '@/domain/grupos-semana'
import {
  destinosDaTransferencia,
  estadoAntesDaTransferencia,
  estadoAoDesfazerTransferencia,
  estadoAposTransferencia,
  isGrupoAbertoNoDia,
} from '@/domain/grupos-transferidos'
import { definirGruposAbertos, isGrupoAberto, LAYOUT_VAZIO } from '@/lib/layout-do-dia'

const ONTEM = '2026-12-03'
const HOJE = '2026-12-04'
const ORIGEM = chaveCardSemana('app', ONTEM)
const DESTINO = chaveCardSemana('app', HOJE)

describe('grupo transferido para outro dia', () => {
  it('o card de destino resolve recolhido mesmo sendo hoje; o de origem não muda', () => {
    const destinos = destinosDaTransferencia([{ seriesId: 'app', data: ONTEM }], () => HOJE)
    const estados = estadoAposTransferencia({ [ORIGEM]: true }, destinos)

    expect(resolveGroupExpanded(estados[DESTINO], HOJE, HOJE)).toBe(false)
    expect(estados[ORIGEM]).toBe(true)
  })

  it('depois que o usuário abre o card de destino, ele resolve aberto', () => {
    const destinos = [{ serieId: 'app', data: HOJE }]
    const recolhido = estadoAposTransferencia({}, destinos)
    const abertoPeloUsuario = { ...recolhido, [DESTINO]: true }

    expect(resolveGroupExpanded(abertoPeloUsuario[DESTINO], HOJE, HOJE)).toBe(true)
  })

  it('no Dia, o estado do card vale antes do da série até o usuário escolher', () => {
    const destinos = [{ serieId: 'app', data: HOJE }]
    const comSerieAberta = definirGruposAbertos(LAYOUT_VAZIO, ['app'], true)
    const layout = {
      ...comSerieAberta,
      estadosDosCards: estadoAposTransferencia(comSerieAberta.estadosDosCards, destinos),
    }

    expect(isGrupoAberto(layout, 'app', DESTINO)).toBe(false)
    expect(isGrupoAberto(layout, 'app', ORIGEM)).toBe(true)
    const abertoPeloUsuario = definirGruposAbertos(layout, ['app'], true, [DESTINO])
    expect(isGrupoAberto(abertoPeloUsuario, 'app', DESTINO)).toBe(true)
    expect(isGrupoAbertoNoDia(undefined, false)).toBe(false)
  })

  it('desfazer devolve o estado salvo de antes (sem estado = sem chave)', () => {
    const destinos = [{ serieId: 'app', data: HOJE }]
    const inicial = { [ORIGEM]: true }
    const antes = estadoAntesDaTransferencia(inicial, destinos)
    const depois = estadoAposTransferencia(inicial, destinos)

    expect(estadoAoDesfazerTransferencia(depois, antes)).toEqual(inicial)
  })

  it('não conta como transferência levar para o mesmo dia', () => {
    expect(destinosDaTransferencia([{ seriesId: 'app', data: HOJE }], () => HOJE)).toEqual([])
  })
})
