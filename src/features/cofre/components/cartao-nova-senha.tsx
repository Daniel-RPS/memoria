import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { avisoDeEmail } from '@/domain/cofre'
import { ErroDeValidacao } from '@/lib/erros'

interface CartaoNovaSenhaProps {
  onSalvar: (dados: { origem: string; email: string; senha: string }) => Promise<void>
  onCancelar: () => void
}

/**
 * Card de cadastro de nova senha, seguindo o molde visual de criação rápida:
 * origem em cima, divisor horizontal, email, senha e botão "Pronto" embaixo.
 */
export function CartaoNovaSenha({ onSalvar, onCancelar }: CartaoNovaSenhaProps) {
  const [origem, setOrigem] = useState('')
  const [email, setEmail] = useState('')
  const [isEmailConferido, setIsEmailConferido] = useState(false)
  const [senha, setSenha] = useState('')
  const [isSenhaVisivel, setIsSenhaVisivel] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [isSalvando, setIsSalvando] = useState(false)
  const avisoEmail = isEmailConferido ? avisoDeEmail(email) : null

  async function handleSubmit(evento: FormEvent) {
    evento.preventDefault()
    if (!origem.trim() || senha.trim().length === 0) {
      setErro('Preencha a origem e a senha.')
      return
    }

    setErro(null)
    setIsSalvando(true)
    try {
      await onSalvar({ origem, email, senha })
      setOrigem('')
      setEmail('')
      setSenha('')
    } catch (falha) {
      setErro(
        falha instanceof ErroDeValidacao
          ? falha.message
          : 'Não foi possível salvar a senha. Tente novamente.',
      )
    } finally {
      setIsSalvando(false)
    }
  }

  function handleKeyDown(evento: KeyboardEvent<HTMLFormElement>) {
    if (evento.key === 'Escape' && !isSalvando) {
      evento.preventDefault()
      onCancelar()
    }
  }

  return (
    <form
      aria-label="Cadastrar nova senha"
      onSubmit={(evento) => void handleSubmit(evento)}
      onKeyDown={handleKeyDown}
      className="mt-4 overflow-hidden rounded-xl border border-pauta bg-papel shadow-xs animate-in fade-in duration-150 motion-reduce:animate-none"
    >
      <div className="px-4 py-3.5">
        <input
          type="text"
          aria-label="Origem da senha"
          placeholder="Escreva da onde vem a senha..."
          value={origem}
          onChange={(evento) => {
            setOrigem(evento.target.value)
            if (erro) setErro(null)
          }}
          disabled={isSalvando}
          autoFocus
          className="w-full rounded-md bg-secondary/75 px-3 py-2 text-[0.9375rem] text-tinta placeholder:text-grafite outline-none focus-visible:ring-2 focus-visible:ring-caneta disabled:opacity-50"
        />
      </div>

      <div className="border-t-2 border-tinta/70 px-4 pt-3.5 pb-4">
        <input
          type="text"
          inputMode="email"
          aria-label="Email"
          placeholder="Email (opcional)"
          autoComplete="off"
          value={email}
          onChange={(evento) => setEmail(evento.target.value)}
          onBlur={() => setIsEmailConferido(true)}
          disabled={isSalvando}
          className="w-full rounded-md bg-secondary/75 px-3 py-2 text-[0.9375rem] text-tinta placeholder:text-grafite outline-none focus-visible:ring-2 focus-visible:ring-caneta disabled:opacity-50"
        />
        {avisoEmail && (
          <p role="status" className="mt-1.5 text-xs text-grafite">
            {avisoEmail}
          </p>
        )}
        <div className="relative mt-2.5 flex items-center">
          <input
            type={isSenhaVisivel ? 'text' : 'password'}
            aria-label="Senha"
            placeholder="Digite ou cole a senha..."
            autoComplete="new-password"
            value={senha}
            onChange={(evento) => {
              setSenha(evento.target.value)
              if (erro) setErro(null)
            }}
            disabled={isSalvando}
            className="w-full rounded-md bg-secondary/75 py-2 pr-10 pl-3 text-[0.9375rem] text-tinta placeholder:text-grafite outline-none focus-visible:ring-2 focus-visible:ring-caneta disabled:opacity-50"
          />
          <button
            type="button"
            aria-label={isSenhaVisivel ? 'Ocultar senha digitada' : 'Mostrar senha digitada'}
            onClick={() => setIsSenhaVisivel((visivel) => !visivel)}
            className="absolute right-1.5 flex size-7 items-center justify-center rounded-md text-grafite transition-colors hover:text-tinta focus-visible:outline-2 focus-visible:outline-caneta"
          >
            {isSenhaVisivel ? (
              <EyeOff aria-hidden className="size-4" />
            ) : (
              <Eye aria-hidden className="size-4" />
            )}
          </button>
        </div>

        {erro && (
          <p role="alert" className="mt-2.5 text-sm text-destructive">
            {erro}
          </p>
        )}

        <div className="mt-4 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancelar}
            disabled={isSalvando}
          >
            Cancelar
          </Button>
          <Button type="submit" disabled={isSalvando} className="rounded-lg px-5">
            {isSalvando ? 'Salvando...' : 'Pronto'}
          </Button>
        </div>
      </div>
    </form>
  )
}
