import { CampoNovoItem } from '@/components/campo-novo-item'
import type { DataLocal } from '@/db/types'
import { useAcoesTarefa } from '@/features/dia/hooks/use-acoes-tarefa'

interface NovaTarefaProps {
  data: DataLocal
  idFormulario?: string
  /** Criação única em diálogo, com título independente do rascunho do Dia. */
  onCriada?: () => void
  /** Chamado quando o campo perde o foco vazio (volta ao botão "+ Nova tarefa"). */
  onFechar?: () => void
}

/** Linha em branco da seção "Tarefas soltas": cria com Enter e continua pronta para a próxima. */
export function NovaTarefa({ data, idFormulario, onCriada, onFechar }: NovaTarefaProps) {
  const { criarTarefa } = useAcoesTarefa()

  return (
    <div className="flex items-center pl-1">
      <span className="w-5 shrink-0" />
      <div className="min-w-0 flex-1 pl-2">
        <CampoNovoItem
          idFormulario={idFormulario}
          rotulo="Nova tarefa"
          autoFocus
          chaveRascunho={onCriada ? undefined : `nova-tarefa:${data}`}
          onSairVazio={onFechar}
          onCriar={async (titulo) => {
            await criarTarefa({ titulo, data })
            onCriada?.()
          }}
        />
      </div>
    </div>
  )
}
