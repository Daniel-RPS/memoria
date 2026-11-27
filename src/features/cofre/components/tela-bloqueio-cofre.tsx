import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  inicializarCofre,
  TAMANHO_MINIMO_SENHA_MESTRA,
  verificarEDestravarCofre,
} from '@/db/repositories/cofre-repository'
import { ErroDeValidacao } from '@/lib/erros'

interface TelaBloqueioCofreProps {
  hasCofreConfigurado: boolean
  onDesbloquear: (chave: CryptoKey) => void
}

/**
 * Tela exibida enquanto a chave derivada da senha mestra não está em memória.
 * Nunca persiste a senha mestra nem a chave fora da sessão atual.
 */
export function TelaBloqueioCofre({ hasCofreConfigurado, onDesbloquear }: TelaBloqueioCofreProps) {
  const [senhaMestra, setSenhaMestra] = useState('')
  const [confirmacao, setConfirmacao] = useState('')
  const [isVisivel, setIsVisivel] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [isProcessando, setIsProcessando] = useState(false)

  async function handleSubmit(evento: FormEvent) {
    evento.preventDefault()
    setErro(null)

    if (!senhaMestra) {
      setErro('Digite a senha mestra para continuar.')
      return
    }

    if (!hasCofreConfigurado) {
      if (senhaMestra.length < TAMANHO_MINIMO_SENHA_MESTRA) {
        setErro(`Use pelo menos ${TAMANHO_MINIMO_SENHA_MESTRA} caracteres para a senha mestra.`)
        return
      }
      if (senhaMestra !== confirmacao) {
        setErro('As senhas digitadas não coincidem.')
        return
      }
    }

    setIsProcessando(true)
    try {
      if (!hasCofreConfigurado) {
        const chave = await inicializarCofre(senhaMestra)
        setSenhaMestra('')
        setConfirmacao('')
        onDesbloquear(chave)
        return
      }

      const chave = await verificarEDestravarCofre(senhaMestra)
      if (!chave) {
        setErro('Senha mestra incorreta.')
        return
      }
      setSenhaMestra('')
      onDesbloquear(chave)
    } catch (falha) {
      setErro(
        falha instanceof ErroDeValidacao
          ? falha.message
          : 'Não foi possível abrir o cofre. Tente novamente.',
      )
    } finally {
      setIsProcessando(false)
    }
  }

  return (
    <section
      aria-labelledby="titulo-bloqueio-cofre"
      className="mt-8 rounded-md border border-pauta bg-papel p-4 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-caneta">
          {hasCofreConfigurado ? (
            <Lock aria-hidden className="size-4" />
          ) : (
            <KeyRound aria-hidden className="size-4" />
          )}
        </span>
        <div>
          <h2 id="titulo-bloqueio-cofre" className="text-xl font-bold">
            {hasCofreConfigurado ? 'Desbloquear cofre' : 'Criar senha mestra do cofre'}
          </h2>
          <p className="mt-1 text-[0.9375rem] text-grafite">
            {hasCofreConfigurado
              ? 'Digite sua senha mestra para descriptografar e gerenciar suas senhas nesta sessão.'
              : 'Suas senhas são criptografadas com AES-GCM no navegador. A senha mestra não fica salva em lugar nenhum; se for perdida, não há como recuperar os registros.'}
          </p>
        </div>
      </div>

      <form onSubmit={(evento) => void handleSubmit(evento)} className="mt-5 space-y-4">
        <div>
          <label htmlFor="cofre-senha-mestra" className="block text-sm font-medium text-tinta">
            Senha mestra
          </label>
          <div className="relative mt-1.5">
            <Input
              id="cofre-senha-mestra"
              type={isVisivel ? 'text' : 'password'}
              autoComplete={hasCofreConfigurado ? 'current-password' : 'new-password'}
              value={senhaMestra}
              onChange={(evento) => setSenhaMestra(evento.target.value)}
              placeholder={
                hasCofreConfigurado
                  ? 'Digite sua senha mestra...'
                  : `Mínimo de ${TAMANHO_MINIMO_SENHA_MESTRA} caracteres`
              }
              className="h-9 pr-10"
              disabled={isProcessando}
              autoFocus
            />
            <button
              type="button"
              aria-label={isVisivel ? 'Ocultar senha mestra' : 'Mostrar senha mestra'}
              onClick={() => setIsVisivel((visivel) => !visivel)}
              className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-grafite transition-colors hover:text-tinta focus-visible:outline-2 focus-visible:outline-caneta"
            >
              {isVisivel ? (
                <EyeOff aria-hidden className="size-4" />
              ) : (
                <Eye aria-hidden className="size-4" />
              )}
            </button>
          </div>
        </div>

        {!hasCofreConfigurado && (
          <div>
            <label
              htmlFor="cofre-confirmar-mestra"
              className="block text-sm font-medium text-tinta"
            >
              Confirmar senha mestra
            </label>
            <Input
              id="cofre-confirmar-mestra"
              type={isVisivel ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmacao}
              onChange={(evento) => setConfirmacao(evento.target.value)}
              placeholder="Repita a senha mestra"
              className="mt-1.5 h-9"
              disabled={isProcessando}
            />
          </div>
        )}

        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}

        <div className="flex justify-end">
          <Button type="submit" disabled={isProcessando}>
            {isProcessando
              ? 'Verificando...'
              : hasCofreConfigurado
                ? 'Desbloquear'
                : 'Criar e abrir cofre'}
          </Button>
        </div>
      </form>
    </section>
  )
}
