import type { RefObject } from 'react'
import { CornerDownRight, Flag, Folder, Play, Square, X } from 'lucide-react'
import { cn } from 'cn'
import { IndicadorAndamento } from '@/components/indicador-andamento'
import { TextoComLinks } from '@/components/texto-com-links'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DialogClose, DialogTitle } from '@/components/ui/dialog'
import type { DataLocal, Subtask } from '@/db/types'
import { podeMarcarAndamento } from '@/domain/andamento'
import type { DonoDoPopup } from '@/domain/popup-subetapas'
import { useAcoesGrupo } from '@/features/dia/hooks/use-acoes-grupo'
import { useAcoesTarefa } from '@/features/dia/hooks/use-acoes-tarefa'
import { useCategoriasDoContexto } from '@/hooks/contexto-categorias'
import { useAndamento } from '@/hooks/use-andamento'
import { useCorNaTela } from '@/hooks/use-cor-na-tela'
import { usePrioridade } from '@/hooks/use-prioridade'
import { classificarTarefa } from '@/lib/categorias'
import { diaCurto, isPendenteDeAntes } from '@/lib/grupos'
import { diasPendente, progressoSubtarefas, textoProgresso } from '@/lib/tarefas'

interface CabecalhoPopupSubetapasProps {
  dono: DonoDoPopup
  subetapas: Subtask[]
  hoje: DataLocal
  botaoFecharRef: RefObject<HTMLButtonElement | null>
}

/** Cabeçalho fixo do popup: a tarefa com as mesmas ações do cartão. */
export function CabecalhoPopupSubetapas({
  dono,
  subetapas,
  hoje,
  botaoFecharRef,
}: CabecalhoPopupSubetapasProps) {
  const { registro } = dono
  const { definirConclusao } = useAcoesTarefa()
  const { definirConclusaoItem } = useAcoesGrupo()
  const { marcarPrioridade, tirarPrioridade } = usePrioridade()
  const { marcarEmAndamento, pararAndamento } = useAndamento()
  const progresso = progressoSubtarefas(subetapas)
  const alvos = dono.tipo === 'tarefa' ? { tarefas: [registro.id] } : { itens: [registro.id] }
  const data = dono.tipo === 'tarefa' ? dono.registro.data : dono.grupo.card.data
  const isPendente = registro.status === 'pendente'
  const isConcluido = registro.status === 'concluida' || registro.status === 'concluido'
  const isTransferido = registro.status === 'transferido'
  const isEmAndamento = isPendente && registro.emAndamento === true
  const isPrioritario = isPendente && registro.prioridade === true
  const isAtrasado =
    dono.tipo === 'tarefa'
      ? diasPendente(dono.registro, hoje) !== null
      : isPendenteDeAntes(dono.registro, data, hoje)

  function handleConcluir(isMarcado: boolean) {
    if (dono.tipo === 'tarefa') void definirConclusao(registro.id, isMarcado)
    else void definirConclusaoItem(registro.id, isMarcado)
  }

  const rotuloPrioridade = isPrioritario ? 'Tirar prioridade' : 'Marcar como prioridade'
  const rotuloAndamento = isEmAndamento ? 'Parar andamento' : 'Marcar como em andamento'

  return (
    <header className="flex shrink-0 items-start gap-2.5 border-b border-pauta py-3 pr-2.5 pl-4">
      {isTransferido ? (
        <CornerDownRight aria-hidden className="mt-1 size-5 shrink-0 text-grafite" />
      ) : (
        <Checkbox
          checked={isConcluido}
          onCheckedChange={(marcada) => handleConcluir(marcada === true)}
          aria-label={isConcluido ? `Desmarcar ${registro.titulo}` : `Concluir ${registro.titulo}`}
          className="mt-1 size-5 rounded-[4px] border-[1.5px] border-tinta/45 bg-papel data-[state=checked]:border-caneta data-[state=checked]:bg-caneta"
        />
      )}
      <div className="min-w-0 flex-1">
        <DialogTitle
          className={cn(
            'pt-0.5 text-base leading-snug font-semibold break-words text-pretty',
            isConcluido && 'text-grafite line-through decoration-tinta/50',
          )}
        >
          <TextoComLinks texto={registro.titulo} />
        </DialogTitle>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-grafite">
          {progresso && (
            <span
              data-contador-popup=""
              className={cn(
                'font-medium tabular-nums',
                progresso.concluidas === progresso.total && 'text-caneta',
              )}
            >
              {textoProgresso(progresso)}
            </span>
          )}
          {isEmAndamento && <IndicadorAndamento desde={registro.emAndamentoDesde} />}
          {isAtrasado && (
            <span className="font-medium whitespace-nowrap text-alerta">
              desde {diaCurto(registro.dataOriginal)}
            </span>
          )}
          <OrigemDaTarefa dono={dono} />
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        {isPendente && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={rotuloPrioridade}
            title={rotuloPrioridade}
            onClick={() => void (isPrioritario ? tirarPrioridade(alvos) : marcarPrioridade(alvos))}
            className={isPrioritario ? 'text-alerta' : 'text-grafite'}
          >
            <Flag />
          </Button>
        )}
        {isPendente && (isEmAndamento || podeMarcarAndamento(registro, data, hoje)) && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={rotuloAndamento}
            title={rotuloAndamento}
            onClick={() => void (isEmAndamento ? pararAndamento(alvos) : marcarEmAndamento(alvos))}
            className={isEmAndamento ? 'text-violeta-profundo' : 'text-grafite'}
          >
            {isEmAndamento ? <Square /> : <Play />}
          </Button>
        )}
        <DialogClose asChild>
          <Button
            ref={botaoFecharRef}
            variant="ghost"
            size="icon-sm"
            aria-label="Fechar"
            title="Fechar"
            className="text-grafite"
          >
            <X />
          </Button>
        </DialogClose>
      </div>
    </header>
  )
}

/** Nome do grupo (item) ou da categoria (tarefa solta, se tiver). */
function OrigemDaTarefa({ dono }: { dono: DonoDoPopup }) {
  const categorias = useCategoriasDoContexto()
  const corNaTela = useCorNaTela()

  if (dono.tipo === 'item') {
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        <Folder aria-hidden className="size-3.5 shrink-0" />
        <span className="min-w-0 break-words">{dono.grupo.serie.titulo}</span>
      </span>
    )
  }
  const classificacao = classificarTarefa(dono.registro, categorias)
  if (!classificacao) return null
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <span
        aria-hidden
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: corNaTela(classificacao.cor) }}
      />
      <span className="min-w-0 break-words">{classificacao.rotulo}</span>
    </span>
  )
}
