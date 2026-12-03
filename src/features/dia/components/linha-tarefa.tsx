import { useMenuDeAcoes } from '@/hooks/use-menu-de-acoes'
import { memo, useState, type ReactNode } from 'react'
import { Paperclip } from 'lucide-react'
import { cn } from 'cn'
import { PainelAnexos } from '@/components/anexos/painel-anexos'
import { FileteDeAndamento, IndicadorAndamento } from '@/components/indicador-andamento'
import { ComBandeira } from '@/components/indicador-prioridade'
import { alvoDePrioridade } from '@/hooks/use-atalho-prioridade'
import { HorarioDaTarefa } from '@/components/horario/horario-da-tarefa'
import { AvisosDaTarefa } from '@/components/lembretes/avisos-da-tarefa'
import { IndicadorNotas } from '@/components/notas/indicador-notas'
import { Checkbox } from '@/components/ui/checkbox'
import type { DataLocal, Subtask, Task } from '@/db/types'
import { classificarTarefa } from '@/lib/categorias'
import { diasPendente, progressoSubtarefas, textoDiasPendente } from '@/lib/tarefas'
import { useCategoriasDoContexto } from '@/hooks/contexto-categorias'
import { useAcoesTarefa } from '@/features/dia/hooks/use-acoes-tarefa'
import { useExtrasDaTarefa } from '@/features/dia/hooks/contexto-extras'
import { useAbrirPopupSubetapas } from '@/features/dia/hooks/contexto-popup-subetapas'
import { useSelecaoDaFolha } from '@/features/dia/hooks/use-selecao'
import { BotaoProgresso } from '@/features/dia/components/botao-progresso'
import { ListaSubtarefas } from '@/features/dia/components/lista-subtarefas'
import { MenuTarefa } from '@/features/dia/components/menu-tarefa'
import { useDuploCliqueParaEditar } from '@/hooks/use-duplo-clique-para-editar'
import { TituloEditavel } from '@/components/titulo-editavel'
import { useCorNaTela } from '@/hooks/use-cor-na-tela'

interface LinhaTarefaProps {
  tarefa: Task
  subtarefas: Subtask[]
  hoje: DataLocal
  /** Alça de arrastar; ausente nas concluídas. */
  alca?: ReactNode
  variant?: 'line' | 'card'
}

/**
 * Uma linha pautada ou cartão: caixa de seleção, título, selo de atraso, progresso e menu.
 * No modo 'card', vira um cartão para a grade de cartões.
 */
function LinhaTarefaComponent({
  tarefa,
  subtarefas,
  hoje,
  alca,
  variant = 'line',
}: LinhaTarefaProps) {
  const { definirConclusao, renomearTarefa } = useAcoesTarefa()
  const [isEditando, setIsEditando] = useState(false)
  const [isSubtarefasAbertas, setIsSubtarefasAbertas] = useState(false)
  const [isFocandoNovaSubtarefa, setIsFocandoNovaSubtarefa] = useState(false)
  const [isAnexosAbertos, setIsAnexosAbertos] = useState(false)
  const [isHorarioAberto, setIsHorarioAberto] = useState(false)
  const [isAvisosAberto, setIsAvisosAberto] = useState(false)
  const { quantidadeAnexos } = useExtrasDaTarefa(tarefa.id)
  const isConcluida = tarefa.status === 'concluida'
  const isEmAndamento = tarefa.status === 'pendente' && tarefa.emAndamento === true
  const isPrioritaria = tarefa.status === 'pendente' && tarefa.prioridade === true
  const dias = diasPendente(tarefa, hoje)
  const progresso = progressoSubtarefas(subtarefas)
  const classificacao = classificarTarefa(tarefa, useCategoriasDoContexto())
  const corNaTela = useCorNaTela()
  const idPainel = `subtarefas-${tarefa.id}`
  const idPainelAnexos = `anexos-${tarefa.id}`
  const { isSelecionando, selecionados, alternar } = useSelecaoDaFolha()
  const abrirPopup = useAbrirPopupSubetapas()
  const isSelecionavel = isSelecionando && !isConcluida
  const menu = useMenuDeAcoes(!isSelecionavel)
  const isSelecionada = !isConcluida && selecionados.has(tarefa.id)

  function handleSalvarTitulo(titulo: string) {
    setIsEditando(false)
    if (titulo !== tarefa.titulo) void renomearTarefa(tarefa.id, titulo)
  }

  function handleAdicionarSubtarefa() {
    if (variant === 'card') {
      abrirPopup({ tipo: 'tarefa', registro: tarefa }, { isFocandoNova: true })
      return
    }
    setIsSubtarefasAbertas(true)
    setIsFocandoNovaSubtarefa(true)
  }

  function handleAbrirAnexos() {
    setIsAnexosAbertos(true)
  }

  function handleAlternarSubtarefas() {
    setIsSubtarefasAbertas((atual) => !atual)
    setIsFocandoNovaSubtarefa(false)
  }

  const duploClique = useDuploCliqueParaEditar(
    () => setIsEditando(true),
    !isEditando && !isSelecionavel,
  )

  const corCategoria = classificacao ? corNaTela(classificacao.cor) : undefined

  if (variant === 'card') {
    return (
      <div
        {...menu.alvo}
        className={cn(
          'group/linha relative flex h-full flex-col overflow-hidden rounded-md border border-pauta bg-papel p-2.5 pl-3 transition-colors motion-reduce:transition-none hover:border-caneta/45 shadow-xs',
          isSelecionada && 'bg-accent border-caneta/50',
          isConcluida && 'opacity-60 bg-papel/50',
        )}
      >
        {/* Faixa de 3px na esquerda com a cor da categoria (sem categoria: cinza neutro) */}
        <span
          aria-hidden
          className="absolute inset-y-0 left-0 w-[3px]"
          style={{ backgroundColor: corCategoria ?? 'var(--color-pauta)' }}
        />

        {isEmAndamento && <FileteDeAndamento />}

        {/* Topo do cartão: checkbox, título e menu */}
        <div className="flex items-start gap-2">
          <div data-sem-arrasto="" className="mt-0.5 shrink-0">
            {isSelecionavel ? (
              <Checkbox
                checked={isSelecionada}
                onCheckedChange={() => alternar(tarefa.id)}
                aria-label={`Selecionar ${tarefa.titulo}`}
                className="size-4 rounded-full border-2 border-caneta data-[state=checked]:bg-caneta"
              />
            ) : (
              <Checkbox
                checked={isConcluida}
                onCheckedChange={(marcada) => void definirConclusao(tarefa.id, marcada === true)}
                aria-label={
                  isConcluida ? `Desmarcar ${tarefa.titulo}` : `Concluir ${tarefa.titulo}`
                }
                className="size-4 rounded-[4px] border-[1.5px] border-tinta/45 bg-papel data-[state=checked]:border-caneta data-[state=checked]:bg-caneta"
              />
            )}
          </div>

          <div
            data-em-andamento={isEmAndamento || undefined}
            data-prioridade={isPrioritaria || undefined}
            data-selecionada={isSelecionada || undefined}
            {...alvoDePrioridade('tarefa', tarefa.id, tarefa.status === 'pendente')}
            {...duploClique}
            data-sem-arrasto={isEditando ? '' : undefined}
            className="min-w-0 flex-1 text-left text-sm leading-[1.4] text-pretty text-tinta/90"
          >
            <ComBandeira isReservado isPrioritario={isPrioritaria && !isEditando}>
              {isSelecionavel ? (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => alternar(tarefa.id)}
                  className="min-w-0 text-left text-sm font-medium leading-[1.4] text-pretty break-words"
                >
                  {tarefa.titulo}
                </button>
              ) : (
                <TituloEditavel
                  isComLinks
                  titulo={tarefa.titulo}
                  isEditando={isEditando}
                  onIniciarEdicao={() => setIsEditando(true)}
                  onSalvar={handleSalvarTitulo}
                  onCancelar={() => setIsEditando(false)}
                  className={cn(
                    'text-sm font-medium leading-[1.4] text-pretty break-words',
                    isConcluida && 'text-grafite line-through decoration-tinta/50',
                  )}
                />
              )}
            </ComBandeira>
          </div>

          {!isSelecionavel && (
            <div
              data-sem-arrasto=""
              className="absolute top-1 right-1 z-10 rounded-md bg-papel opacity-0 group-hover/linha:opacity-100 focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100"
            >
              <MenuTarefa
                menu={menu}
                tarefa={tarefa}
                hoje={hoje}
                onRenomear={() => setIsEditando(true)}
                onAdicionarSubtarefa={handleAdicionarSubtarefa}
                onAbrirAnexos={handleAbrirAnexos}
                onDefinirHorario={() => setIsHorarioAberto(true)}
                onNotificar={() => setIsAvisosAberto(true)}
              />
            </div>
          )}
        </div>

        {/* Rodapé do cartão: indicadores e badges */}
        <div
          data-sem-arrasto=""
          className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-2 pl-6 text-xs font-normal text-grafite"
        >
          {isEmAndamento && !isEditando && (
            <IndicadorAndamento desde={tarefa.emAndamentoDesde} isCompacto />
          )}
          {!isEditando && (
            <HorarioDaTarefa
              alvo={{ tipo: 'tarefa', id: tarefa.id }}
              horario={tarefa.horario}
              titulo={tarefa.titulo}
              isAberto={isHorarioAberto}
              onMudarAberto={setIsHorarioAberto}
              isCompacto
            />
          )}
          {!isEditando && (
            <AvisosDaTarefa
              alvo={{ tipo: 'tarefa', id: tarefa.id }}
              data={tarefa.data}
              horario={tarefa.horario}
              titulo={tarefa.titulo}
              isAberto={isAvisosAberto}
              onMudarAberto={setIsAvisosAberto}
              isCompacto
            />
          )}
          {!isEditando && (
            <IndicadorNotas vinculo={{ tipo: 'tarefa', id: tarefa.id }} titulo={tarefa.titulo} />
          )}
          {dias !== null && !isEditando && (
            <span className="text-[0.6875rem] font-normal whitespace-nowrap text-alerta">
              {textoDiasPendente(dias)}
            </span>
          )}
          {progresso && !isEditando && (
            <BotaoProgresso
              progresso={progresso}
              tituloTarefa={tarefa.titulo}
              abrePopupDe={tarefa.id}
              onAlternar={() => abrirPopup({ tipo: 'tarefa', registro: tarefa })}
              isCompacto
            />
          )}
          {quantidadeAnexos > 0 && !isEditando && (
            <button
              type="button"
              onClick={() => setIsAnexosAbertos((atual) => !atual)}
              aria-expanded={isAnexosAbertos}
              aria-controls={idPainelAnexos}
              aria-label={`Anexos de ${tarefa.titulo}: ${quantidadeAnexos === 1 ? '1 anexo' : `${quantidadeAnexos} anexos`}`}
              className="flex items-center gap-0.5 rounded-sm text-xs text-grafite tabular-nums hover:text-tinta focus-visible:outline-2 focus-visible:outline-caneta"
            >
              <Paperclip aria-hidden className="size-3" />
              {quantidadeAnexos}
            </button>
          )}
        </div>

        {/* Rodapé da categoria: bolinha + nome */}
        {classificacao && !isEditando && (
          <div
            data-sem-arrasto=""
            className="mt-1.5 flex items-center gap-1.5 pl-6 text-xs text-grafite"
          >
            <span
              aria-hidden
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: corCategoria }}
            />
            <span className="truncate">{classificacao.rotulo}</span>
          </div>
        )}

        {/* Anexos abertos dentro do cartão (as subetapas abrem no popup) */}
        {isAnexosAbertos && (
          <div
            id={idPainelAnexos}
            data-no-drag=""
            data-sem-arrasto=""
            className="mt-2 border-t border-pauta/60 pt-2"
          >
            <PainelAnexos
              dono={{ tipo: 'task', id: tarefa.id }}
              descricaoDono={`da tarefa ${tarefa.titulo}`}
            />
          </div>
        )}
      </div>
    )
  }

  return (
    <div {...menu.alvo} className="relative border-b border-pauta">
      <div
        data-em-andamento={isEmAndamento || undefined}
        data-prioridade={isPrioritaria || undefined}
        data-selecionada={isSelecionada || undefined}
        {...alvoDePrioridade('tarefa', tarefa.id, tarefa.status === 'pendente')}
        {...duploClique}
        className={cn(
          'group/linha relative flex min-h-12 items-center gap-2 pr-2 pl-1',
          isSelecionada && 'bg-accent',
        )}
      >
        {isEmAndamento && <FileteDeAndamento />}
        <span className="flex w-5 shrink-0 justify-center">{!isSelecionavel && alca}</span>
        {isSelecionavel ? (
          <Checkbox
            checked={isSelecionada}
            onCheckedChange={() => alternar(tarefa.id)}
            aria-label={`Selecionar ${tarefa.titulo}`}
            className="size-5 rounded-full border-2 border-caneta data-[state=checked]:bg-caneta"
          />
        ) : (
          <Checkbox
            checked={isConcluida}
            onCheckedChange={(marcada) => void definirConclusao(tarefa.id, marcada === true)}
            aria-label={isConcluida ? `Desmarcar ${tarefa.titulo}` : `Concluir ${tarefa.titulo}`}
            className="size-5 rounded-[4px] border-[1.5px] border-tinta/45 bg-papel data-[state=checked]:border-caneta data-[state=checked]:bg-caneta"
          />
        )}
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-2 pl-1">
          <ComBandeira isPrioritario={isPrioritaria && !isEditando}>
            {isSelecionavel ? (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => alternar(tarefa.id)}
                className="min-w-0 text-left text-base break-words"
              >
                {tarefa.titulo}
              </button>
            ) : (
              <TituloEditavel
                isComLinks
                titulo={tarefa.titulo}
                isEditando={isEditando}
                onIniciarEdicao={() => setIsEditando(true)}
                onSalvar={handleSalvarTitulo}
                onCancelar={() => setIsEditando(false)}
                className={cn(isConcluida && 'text-grafite line-through decoration-tinta/50')}
              />
            )}
          </ComBandeira>
          {isEmAndamento && !isEditando && <IndicadorAndamento desde={tarefa.emAndamentoDesde} />}
          {!isEditando && (
            <HorarioDaTarefa
              alvo={{ tipo: 'tarefa', id: tarefa.id }}
              horario={tarefa.horario}
              titulo={tarefa.titulo}
              isAberto={isHorarioAberto}
              onMudarAberto={setIsHorarioAberto}
            />
          )}
          {!isEditando && (
            <AvisosDaTarefa
              alvo={{ tipo: 'tarefa', id: tarefa.id }}
              data={tarefa.data}
              horario={tarefa.horario}
              titulo={tarefa.titulo}
              isAberto={isAvisosAberto}
              onMudarAberto={setIsAvisosAberto}
            />
          )}
          {!isEditando && (
            <IndicadorNotas vinculo={{ tipo: 'tarefa', id: tarefa.id }} titulo={tarefa.titulo} />
          )}
          {dias !== null && !isEditando && (
            <span className="text-xs font-medium whitespace-nowrap text-alerta">
              {textoDiasPendente(dias)}
            </span>
          )}
          {classificacao && !isEditando && (
            <span className="flex items-center gap-1.5 text-sm whitespace-nowrap text-grafite">
              <span
                aria-hidden
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: corNaTela(classificacao.cor) }}
              />
              {classificacao.rotulo}
            </span>
          )}
          {progresso && !isEditando && (
            <BotaoProgresso
              progresso={progresso}
              tituloTarefa={tarefa.titulo}
              isAberto={isSubtarefasAbertas}
              idPainel={idPainel}
              onAlternar={handleAlternarSubtarefas}
            />
          )}
          {quantidadeAnexos > 0 && !isEditando && (
            <button
              type="button"
              onClick={() => setIsAnexosAbertos((atual) => !atual)}
              aria-expanded={isAnexosAbertos}
              aria-controls={idPainelAnexos}
              aria-label={`Anexos de ${tarefa.titulo}: ${quantidadeAnexos === 1 ? '1 anexo' : `${quantidadeAnexos} anexos`}`}
              className="flex items-center gap-1 rounded-sm text-sm text-grafite tabular-nums hover:text-tinta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-caneta"
            >
              <Paperclip aria-hidden className="size-3.5" />
              {quantidadeAnexos}
            </button>
          )}
        </div>
        {!isSelecionavel && (
          <MenuTarefa
            menu={menu}
            tarefa={tarefa}
            hoje={hoje}
            onRenomear={() => setIsEditando(true)}
            onAdicionarSubtarefa={handleAdicionarSubtarefa}
            onAbrirAnexos={handleAbrirAnexos}
            onDefinirHorario={() => setIsHorarioAberto(true)}
            onNotificar={() => setIsAvisosAberto(true)}
          />
        )}
      </div>

      {isAnexosAbertos && (
        <div id={idPainelAnexos} className="pr-3 pb-3 pl-[3.25rem]">
          <PainelAnexos
            dono={{ tipo: 'task', id: tarefa.id }}
            descricaoDono={`da tarefa ${tarefa.titulo}`}
          />
        </div>
      )}
      {isSubtarefasAbertas && (
        <div id={idPainel} className="pb-2 pl-[3.25rem]">
          <ListaSubtarefas
            dono={tarefa}
            subtarefas={subtarefas}
            isFocandoNovaSubtarefa={isFocandoNovaSubtarefa}
            onFechar={() => setIsSubtarefasAbertas(false)}
          />
        </div>
      )}
    </div>
  )
}

export const LinhaTarefa = memo(LinhaTarefaComponent)
