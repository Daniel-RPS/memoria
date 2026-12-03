import { useDraggable } from '@dnd-kit/core'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { cn } from 'cn'
import type { DataLocal, Task } from '@/db/types'
import { useCategoriasDoContexto } from '@/hooks/contexto-categorias'
import { classificarTarefa } from '@/lib/categorias'
import type { GrupoDoDia } from '@/lib/grupos'
import { useCorNaTela } from '@/hooks/use-cor-na-tela'
import { useMenuDeAcoes } from '@/hooks/use-menu-de-acoes'
import { MenuTarefa } from '@/features/dia/components/menu-tarefa'
import type { GrupoParaEscolher } from '@/features/dia/hooks/contexto-extras'
import {
  DialogoAcaoTarefa,
  type AcaoTarefaMes,
} from '@/features/mes/components/dialogo-acao-tarefa'

interface ChipTarefaProps {
  tarefa: Task
  hoje: DataLocal
  /** Cópia que acompanha o ponteiro enquanto arrasta. */
  isSobreposto?: boolean
}

/** Tarefa em uma linha: cor da categoria e título cortado. Atrasadas ganham o marca-texto. */
export function ChipTarefa({ tarefa, hoje, isSobreposto }: ChipTarefaProps) {
  const classificacao = classificarTarefa(tarefa, useCategoriasDoContexto())
  const corNaTela = useCorNaTela()
  const isAtrasada = tarefa.data < hoje

  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-1.5 rounded-sm border-l-[3px] bg-papel px-1.5 py-0.5 text-xs leading-snug',
        isAtrasada && 'bg-marca-texto text-violeta-profundo',
        isSobreposto && 'rotate-1 shadow-lg ring-2 ring-caneta/40',
      )}
      style={{ borderLeftColor: classificacao ? corNaTela(classificacao.cor) : 'var(--pauta)' }}
    >
      <span className="truncate">{tarefa.titulo}</span>
    </span>
  )
}

/** Chip que pode ser arrastado para outro dia; um clique simples abre o dia. */
export function ChipTarefaArrastavel({
  tarefa,
  hoje,
  gruposDoDia,
}: Omit<ChipTarefaProps, 'isSobreposto'> & { gruposDoDia: GrupoParaEscolher[] }) {
  const navigate = useNavigate()
  const { active, attributes, listeners, node, setNodeRef, isDragging } = useDraggable({
    id: tarefa.id,
    data: { data: tarefa.data },
  })
  const menu = useMenuDeAcoes(active === null)
  const [acao, setAcao] = useState<AcaoTarefaMes | null>(null)

  return (
    <>
      {/* O papel de botão vem de attributes. Um button nativo dispararia clique ao soltar Espaço. */}
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        {...menu.alvo}
        data-abre-subetapas={tarefa.id}
        aria-haspopup="menu"
        onClick={() => navigate(`/dia/${tarefa.data}`)}
        aria-roledescription="tarefa arrastável"
        aria-label={`${tarefa.titulo}. Espaço para mover; Enter abre o dia.`}
        onKeyDown={(evento) => {
          menu.alvo.onKeyDown(evento)
          if (evento.defaultPrevented) return
          if (evento.key === 'Enter') navigate(`/dia/${tarefa.data}`)
          else listeners?.onKeyDown?.(evento)
        }}
        className={cn(
          'block w-full min-w-0 cursor-grab touch-none rounded-sm text-left focus-visible:outline-2 focus-visible:outline-caneta active:cursor-grabbing',
          isDragging && 'opacity-30',
        )}
      >
        <ChipTarefa tarefa={tarefa} hoje={hoje} />
      </div>
      <MenuTarefa
        menu={menu}
        tarefa={tarefa}
        hoje={hoje}
        gruposDoDia={gruposDoDia}
        isSomenteContexto
        onRenomear={() => setAcao('renomear')}
        onAdicionarSubtarefa={() => setAcao('subetapas')}
        onAbrirAnexos={() => setAcao('anexos')}
        onDefinirHorario={() => setAcao('horario')}
        onNotificar={() => setAcao('avisos')}
      />
      {acao && (
        <DialogoAcaoTarefa
          acao={acao}
          tarefa={tarefa}
          hoje={hoje}
          onFechar={() => setAcao(null)}
          onRestaurarFoco={() => node.current?.focus({ preventScroll: true })}
        />
      )}
    </>
  )
}

interface ChipGrupoProps {
  grupo: GrupoDoDia
  /** Itens pendentes do card. */
  quantidade: number
  hoje: DataLocal
  isSobreposto?: boolean
}

/** Card de grupo em uma linha: "Casa · 2" (itens pendentes), na cor da categoria. */
export function ChipGrupo({ grupo, quantidade, hoje, isSobreposto }: ChipGrupoProps) {
  const classificacao = classificarTarefa(grupo.serie, useCategoriasDoContexto())
  const corNaTela = useCorNaTela()
  const isAtrasado = grupo.card.data < hoje

  return (
    <span
      className={cn(
        'flex min-w-0 items-center gap-1.5 rounded-sm border-l-[3px] bg-papel px-1.5 py-0.5 text-xs leading-snug font-semibold',
        isAtrasado && 'bg-marca-texto text-violeta-profundo',
        isSobreposto && 'rotate-1 shadow-lg ring-2 ring-caneta/40',
      )}
      style={{ borderLeftColor: classificacao ? corNaTela(classificacao.cor) : 'var(--grafite)' }}
    >
      <span className="truncate">{grupo.serie.titulo}</span>
      <span className="font-normal text-grafite tabular-nums">· {quantidade}</span>
    </span>
  )
}

/** Chip do card: arrastar para outro dia copia os pendentes; um clique abre o dia. */
export function ChipGrupoArrastavel(props: Omit<ChipGrupoProps, 'isSobreposto'>) {
  const navigate = useNavigate()
  const { card, serie } = props.grupo
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: card.id,
    data: { data: card.data, isGrupo: true },
  })

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={() => navigate(`/dia/${card.data}`)}
      aria-roledescription="grupo arrastável"
      aria-label={`Grupo ${serie.titulo}, ${props.quantidade} pendentes. Espaço para levar os pendentes a outro dia; Enter abre o dia.`}
      onKeyDown={(evento) => {
        if (evento.key === 'Enter') navigate(`/dia/${card.data}`)
        else listeners?.onKeyDown?.(evento)
      }}
      className={cn(
        'block w-full min-w-0 cursor-grab touch-none rounded-sm text-left focus-visible:outline-2 focus-visible:outline-caneta active:cursor-grabbing',
        isDragging && 'opacity-30',
      )}
    >
      <ChipGrupo {...props} />
    </div>
  )
}
