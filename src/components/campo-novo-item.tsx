import { useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Plus } from 'lucide-react'
import { z } from 'zod'
import { cn } from 'cn'
import { titulosDoTextoColado } from '@/domain/subetapas'
import { ErroDeValidacao } from '@/lib/erros'
import { esquemaNovoItem, TAMANHO_MAXIMO_TITULO, type NovoItemInput } from '@/lib/esquemas'
import { lerRascunho } from '@/lib/rascunhos'
import { useRascunho } from '@/hooks/use-rascunho'

interface CampoNovoItemProps {
  /** Identifica o formulário quando o botão de envio fica fora do campo. */
  idFormulario?: string
  /** Texto do placeholder e nome acessível, ex.: "Nova tarefa". */
  rotulo: string
  /** Nome acessível mais específico, quando há vários campos iguais na tela. */
  nomeAcessivel?: string
  onCriar: (titulo: string) => Promise<unknown>
  /** `compacto` é usado nas subtarefas. */
  tamanho?: 'normal' | 'compacto'
  autoFocus?: boolean
  /** Chamado quando o campo perde o foco vazio (ex.: fechar um painel que só tem o campo). */
  onSairVazio?: () => void
  /** Texto colado com várias linhas: uma chamada com um título por linha, em vez de um só campo. */
  onColarVarias?: (titulos: string[]) => Promise<unknown>
  /** Backspace com o campo vazio (ex.: voltar para editar o item anterior). */
  onApagarVazio?: () => void
  /** Esc com o campo já vazio (ex.: sair da lista). */
  onSairComEsc?: () => void
  /** Chave para gravação automática de rascunho no localStorage. */
  chaveRascunho?: string
}

const esquemaRascunhoItem = z.string()

/** Linha em branco que cria um item com Enter e continua pronta para o próximo. Esc limpa. */
export function CampoNovoItem({
  idFormulario,
  rotulo,
  nomeAcessivel,
  onCriar,
  tamanho = 'normal',
  autoFocus,
  onSairVazio,
  onColarVarias,
  onApagarVazio,
  onSairComEsc,
  chaveRascunho,
}: CampoNovoItemProps) {
  const idErro = useId()
  const [rascunhoInicial] = useState(() =>
    chaveRascunho ? lerRascunho(chaveRascunho, esquemaRascunhoItem) : null,
  )

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<NovoItemInput>({
    resolver: zodResolver(esquemaNovoItem),
    defaultValues: { titulo: rascunhoInicial ?? '' },
  })
  const erro = errors.titulo?.message
  const isCompacto = tamanho === 'compacto'

  const tituloAtual = useWatch({ control, name: 'titulo' }) ?? ''

  const { limpar: limparRascunhoDoCampo } = useRascunho({
    chave: chaveRascunho ?? '',
    valor: tituloAtual,
    isVazio: (v) => !chaveRascunho || v.trim() === '',
  })

  async function handleCriar({ titulo }: NovoItemInput) {
    if (chaveRascunho) limparRascunhoDoCampo()
    // Limpa antes de gravar: quem digita rápido não perde o que já começou a escrever.
    reset({ titulo: '' })
    try {
      await onCriar(titulo)
    } catch (erro) {
      setValue('titulo', titulo)
      setError('titulo', {
        message:
          erro instanceof ErroDeValidacao
            ? erro.message
            : 'Não foi possível salvar. Tente de novo.',
      })
    }
  }

  return (
    <form id={idFormulario} onSubmit={handleSubmit(handleCriar)}>
      <label className={cn('flex items-center gap-2 pr-2', isCompacto ? 'min-h-9' : 'min-h-12')}>
        <Plus
          className={cn('shrink-0 text-grafite', isCompacto ? 'size-4' : 'size-5')}
          aria-hidden
        />
        <input
          {...register('titulo', {
            onBlur: (evento) => {
              if (onSairVazio && !evento.target.value.trim()) onSairVazio()
            },
          })}
          placeholder={rotulo}
          aria-label={nomeAcessivel ?? rotulo}
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? idErro : undefined}
          maxLength={TAMANHO_MAXIMO_TITULO}
          autoComplete="off"
          autoFocus={autoFocus}
          onPaste={(evento) => {
            if (!onColarVarias) return
            const titulos = titulosDoTextoColado(evento.clipboardData.getData('text'))
            if (titulos.length < 2) return
            evento.preventDefault()
            void onColarVarias(titulos)
          }}
          onKeyDown={(evento) => {
            const isVazio = evento.currentTarget.value === ''
            if (evento.key === 'Escape') {
              if (chaveRascunho) limparRascunhoDoCampo()
              reset({ titulo: '' })
              clearErrors()
              if (isVazio) onSairComEsc?.()
            } else if (evento.key === 'Backspace' && isVazio && onApagarVazio) {
              evento.preventDefault()
              onApagarVazio()
            }
          }}
          className={cn(
            'w-full min-w-0 bg-transparent pl-1 placeholder:text-grafite focus:outline-none',
            isCompacto ? 'h-9 text-[0.9375rem]' : 'h-12 text-base',
          )}
        />
      </label>
      {erro && (
        <p id={idErro} className="pb-2 pl-7 text-sm text-destructive">
          {erro}
        </p>
      )}
    </form>
  )
}
