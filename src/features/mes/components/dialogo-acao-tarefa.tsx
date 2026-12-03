import { PainelAnexos } from '@/components/anexos/painel-anexos'
import { FormularioHorario } from '@/components/horario/horario-da-tarefa'
import { AvisosDoAlvo } from '@/components/lembretes/avisos-da-tarefa'
import { TituloEditavel } from '@/components/titulo-editavel'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { DataLocal, Task } from '@/db/types'
import { PopupSubetapas } from '@/features/dia/components/popup-subetapas'
import { useAcoesTarefa } from '@/features/dia/hooks/use-acoes-tarefa'
import { useSubetapasDaTarefa } from '@/features/mes/hooks/use-subetapas-da-tarefa'
import { ContextoSubetapas } from '@/hooks/contexto-subetapas'

const TITULOS = {
  renomear: 'Renomear tarefa',
  anexos: 'Anexos da tarefa',
  horario: 'Horário da tarefa',
  avisos: 'Avisos da tarefa',
}

export type AcaoTarefaMes = keyof typeof TITULOS | 'subetapas'

interface DialogoAcaoTarefaProps {
  acao: AcaoTarefaMes
  tarefa: Task
  hoje: DataLocal
  onFechar: () => void
  onRestaurarFoco: () => void
}

export function DialogoAcaoTarefa({
  acao,
  tarefa,
  hoje,
  onFechar,
  onRestaurarFoco,
}: DialogoAcaoTarefaProps) {
  const { renomearTarefa } = useAcoesTarefa()

  if (acao === 'subetapas') {
    return <SubetapasDaTarefa tarefa={tarefa} hoje={hoje} onFechar={onFechar} />
  }

  const alvo = { tipo: 'tarefa', id: tarefa.id } as const

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && onFechar()}>
      <DialogContent
        onCloseAutoFocus={(evento) => {
          evento.preventDefault()
          onRestaurarFoco()
        }}
      >
        <DialogHeader>
          <DialogTitle>{TITULOS[acao]}</DialogTitle>
          <DialogDescription>{tarefa.titulo}</DialogDescription>
        </DialogHeader>
        {acao === 'renomear' && (
          <TituloEditavel
            titulo={tarefa.titulo}
            isEditando
            onIniciarEdicao={() => {}}
            onCancelar={onFechar}
            onSalvar={(titulo) => {
              if (titulo !== tarefa.titulo) void renomearTarefa(tarefa.id, titulo)
              onFechar()
            }}
          />
        )}
        {acao === 'anexos' && (
          <PainelAnexos
            dono={{ tipo: 'task', id: tarefa.id }}
            descricaoDono={`da tarefa ${tarefa.titulo}`}
          />
        )}
        {acao === 'horario' && (
          <FormularioHorario
            alvo={alvo}
            horario={tarefa.horario}
            titulo={tarefa.titulo}
            onFechar={onFechar}
          />
        )}
        {acao === 'avisos' && (
          <AvisosDoAlvo
            alvo={alvo}
            data={tarefa.data}
            horario={tarefa.horario}
            titulo={tarefa.titulo}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function SubetapasDaTarefa({
  tarefa,
  hoje,
  onFechar,
}: Pick<DialogoAcaoTarefaProps, 'tarefa' | 'hoje' | 'onFechar'>) {
  const subtarefas = useSubetapasDaTarefa(tarefa.id)
  return (
    <ContextoSubetapas.Provider value={subtarefas}>
      <PopupSubetapas
        dono={{ tipo: 'tarefa', registro: tarefa }}
        hoje={hoje}
        isAberto
        isFocandoNova
        onFechar={onFechar}
      />
    </ContextoSubetapas.Provider>
  )
}
