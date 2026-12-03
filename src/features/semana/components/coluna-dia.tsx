import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useCombinedRefs } from '@dnd-kit/utilities'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Link } from 'react-router'
import { cn } from 'cn'
import { useDndContext } from '@dnd-kit/core'
import { CampoNovoGrupo } from '@/components/campo-novo-grupo'
import { useAnimarReordenacao } from '@/hooks/use-animar-reordenacao'
import { CirculoHoje } from '@/components/circulo-hoje'
import { CampoNovoItem } from '@/components/campo-novo-item'
import { criarGrupo } from '@/db/repositories/group-repository'
import { criarTarefa } from '@/db/repositories/task-repository'
import type { DataLocal, Subtask, Task } from '@/db/types'
import { deDataLocal } from '@/lib/datas'
import type { GrupoDoDia } from '@/lib/grupos'
import { ItemGrupoSemana } from '@/features/semana/components/item-grupo-semana'
import { ItemTarefaSemana } from '@/features/semana/components/item-tarefa-semana'

/** Prefixo do id da área de soltar de cada dia (o resto do id é a data). */
export const PREFIXO_COLUNA = 'dia:'

const SEM_SUBTAREFAS: Subtask[] = []

interface ColunaDiaProps {
  data: DataLocal
  hoje: DataLocal
  /** Ids das tarefas soltas pendentes e dos cards, na ordem mostrada. */
  ids: string[]
  tarefaPorId: Map<string, Task>
  grupoPorId: Map<string, GrupoDoDia>
  concluidas: Task[]
  isFiltrado: boolean
  subtarefasPorTarefa: Map<string, Subtask[]>
}

/** Um dia da semana: cabeçalho que abre o dia, pendentes e cards arrastáveis e nova tarefa. */
export function ColunaDia({
  data,
  hoje,
  ids,
  tarefaPorId,
  grupoPorId,
  concluidas,
  isFiltrado,
  subtarefasPorTarefa,
}: ColunaDiaProps) {
  const { setNodeRef, isOver } = useDroppable({ id: `${PREFIXO_COLUNA}${data}` })
  const { active } = useDndContext()
  const listaAnimada = useAnimarReordenacao(ids.join('|'), active !== null)
  const refDaLista = useCombinedRefs(setNodeRef, listaAnimada)
  const dia = deDataLocal(data)
  const isHoje = data === hoje
  const nomeCurto = format(dia, 'EEE, d', { locale: ptBR })
  const nomeCompleto = format(dia, "EEEE, d 'de' MMMM", { locale: ptBR })

  return (
    <section
      aria-label={nomeCompleto}
      data-hoje={isHoje ? '' : undefined}
      className={cn(
        'flex min-w-0 flex-col border-b border-pauta md:border-b-0 md:border-l md:first:border-l-0',
        isHoje && 'bg-marca-texto/40',
      )}
    >
      <h2 className="px-2.5 pt-3 pb-2">
        <Link
          to={`/dia/${data}`}
          className="group flex items-end justify-between gap-2 rounded-sm focus-visible:outline-2 focus-visible:outline-caneta"
        >
          <span className="flex flex-col text-sm leading-tight">
            <span className="text-grafite capitalize">{format(dia, 'EEE', { locale: ptBR })}</span>
            {isHoje && <span className="font-medium text-violeta-profundo">hoje</span>}
          </span>
          <span
            className={cn(
              'relative text-4xl leading-none font-extrabold tabular-nums [font-stretch:75%] group-hover:text-caneta',
              isHoje && 'text-caneta',
            )}
          >
            {format(dia, 'd')}
            {isHoje && <CirculoHoje />}
          </span>
        </Link>
      </h2>

      <SortableContext
        id={`${PREFIXO_COLUNA}${data}`}
        items={ids}
        strategy={verticalListSortingStrategy}
      >
        <ul
          ref={refDaLista}
          aria-label={`Pendentes de ${nomeCompleto}`}
          className={cn(
            'flex min-h-16 flex-1 flex-col px-1.5 pb-2 transition-colors',
            isOver && 'bg-accent',
          )}
        >
          {ids.map((id) => {
            const grupo = grupoPorId.get(id)
            if (grupo) return <ItemGrupoSemana key={id} grupo={grupo} hoje={hoje} />
            const tarefa = tarefaPorId.get(id)
            return tarefa ? (
              <ItemTarefaSemana
                key={id}
                tarefa={tarefa}
                subtarefas={subtarefasPorTarefa.get(id) ?? SEM_SUBTAREFAS}
                hoje={hoje}
              />
            ) : null
          })}
        </ul>
      </SortableContext>

      <div className="px-1.5">
        <CampoNovoItem
          rotulo="Nova tarefa"
          nomeAcessivel={`Nova tarefa em ${nomeCurto}`}
          tamanho="compacto"
          onCriar={(titulo) => criarTarefa({ titulo, data })}
        />
        <CampoNovoGrupo
          nomeAcessivel={`Novo grupo em ${nomeCurto}`}
          tamanho="compacto"
          onCriar={(dados) => criarGrupo({ ...dados, data })}
        />
      </div>
      {isFiltrado &&
        concluidas.map((tarefa) => (
          <Link
            key={tarefa.id}
            to={`/dia/${data}`}
            className="px-2.5 pb-1 text-sm text-grafite line-through hover:text-tinta focus-visible:outline-2 focus-visible:outline-caneta"
          >
            {tarefa.titulo}
          </Link>
        ))}
      {!isFiltrado && concluidas.length > 0 && (
        <Link
          to={`/dia/${data}`}
          className="px-2.5 pb-3 text-sm text-grafite hover:text-tinta focus-visible:outline-2 focus-visible:outline-caneta"
        >
          {concluidas.length === 1 ? '1 concluída' : `${concluidas.length} concluídas`}
        </Link>
      )}
    </section>
  )
}
