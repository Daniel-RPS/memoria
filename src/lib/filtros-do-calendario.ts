import type { GroupSeries, Task } from '@/db/types'
import type { GrupoDoDia } from '@/lib/grupos'
import { normalizar } from '@/lib/procedimentos'

export interface FiltrosDoCalendario {
  busca: string
  series: string[]
}

export const FILTROS_VAZIOS: FiltrosDoCalendario = { busca: '', series: [] }

export function seriesDosGrupos(grupos: GrupoDoDia[]): GroupSeries[] {
  return [...new Map(grupos.map(({ serie }) => [serie.id, serie])).values()].sort((a, b) =>
    a.titulo.localeCompare(b.titulo, 'pt-BR'),
  )
}

export function filtrarCalendario({ busca, series }: FiltrosDoCalendario) {
  const termo = normalizar(busca)
  const selecionados = new Set(series)
  const corresponde = (titulo: string) => !termo || normalizar(titulo).includes(termo)

  return {
    isAtivo: Boolean(termo || selecionados.size),
    isBuscando: Boolean(termo),
    tarefa: (tarefa: Task) => selecionados.size === 0 && corresponde(tarefa.titulo),
    grupo: ({ serie, itens }: GrupoDoDia) =>
      (selecionados.size === 0 || selecionados.has(serie.id)) &&
      (corresponde(serie.titulo) || itens.some((item) => corresponde(item.titulo))),
  }
}
