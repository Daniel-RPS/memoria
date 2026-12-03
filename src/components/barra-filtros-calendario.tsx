import { ListFilter, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { GroupSeries } from '@/db/types'
import { FILTROS_VAZIOS, type FiltrosDoCalendario } from '@/lib/filtros-do-calendario'

interface BarraFiltrosCalendarioProps {
  filtros: FiltrosDoCalendario
  series: GroupSeries[]
  onAlterar: (filtros: FiltrosDoCalendario) => void
}

export function BarraFiltrosCalendario({
  filtros,
  series,
  onAlterar,
}: BarraFiltrosCalendarioProps) {
  const total = filtros.series.length

  return (
    <div
      role="group"
      aria-label="Filtros do calendário"
      className="mt-4 flex flex-wrap items-center gap-2"
    >
      <label className="relative w-72 max-w-full">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-grafite"
        />
        <span className="sr-only">Pesquisar no período</span>
        <Input
          type="search"
          placeholder="Pesquisar no período"
          value={filtros.busca}
          onChange={(evento) => onAlterar({ ...filtros, busca: evento.target.value })}
          className="pl-8"
        />
      </label>
      <Popover>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline">
            <ListFilter aria-hidden />
            {total ? `Grupos (${total})` : 'Grupos'}
          </Button>
        </PopoverTrigger>
        <PopoverContent aria-label="Filtrar por grupo" align="start">
          {series.length === 0 ? (
            <p className="text-grafite">Nenhum grupo neste período.</p>
          ) : (
            <ul className="max-h-60 overflow-y-auto">
              {series.map(({ id, titulo }) => (
                <li key={id}>
                  <label className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-accent">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-caneta"
                      checked={filtros.series.includes(id)}
                      onChange={({ target }) =>
                        onAlterar({
                          ...filtros,
                          series: target.checked
                            ? [...filtros.series, id]
                            : filtros.series.filter((serie) => serie !== id),
                        })
                      }
                    />
                    <span className="min-w-0 wrap-break-word">{titulo}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </PopoverContent>
      </Popover>
      {(filtros.busca || total > 0) && (
        <Button type="button" variant="ghost" onClick={() => onAlterar(FILTROS_VAZIOS)}>
          Limpar filtros
        </Button>
      )}
    </div>
  )
}
