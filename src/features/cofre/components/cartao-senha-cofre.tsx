import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Check, ChevronDown, Eye, EyeOff, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { ConteudoRecolhivel } from '@/components/secao-recolhivel'
import { Button } from '@/components/ui/button'
import {
  decifrarSenhaDoCofre,
  editarEmailNoCofre,
  editarSenhaNoCofre,
  editarTituloNoCofre,
  type EntradaDoCofre,
} from '@/db/repositories/cofre-repository'
import { avisoDeEmail } from '@/domain/cofre'
import { BotaoExcluirSenha } from '@/features/cofre/components/botao-excluir-senha'
import { CampoEditavel } from '@/features/cofre/components/campo-editavel'
import { ErroDeValidacao } from '@/lib/erros'

type CampoDoCartao = 'titulo' | 'email' | 'senha'

const CLASSES_DO_LAPIS =
  'flex size-7 shrink-0 items-center justify-center rounded-md text-grafite transition-colors hover:bg-secondary hover:text-tinta focus-visible:outline-2 focus-visible:outline-caneta motion-reduce:transition-none'

interface CartaoSenhaCofreProps {
  entrada: EntradaDoCofre
  chaveMestra: CryptoKey
  onExcluir: (id: string) => Promise<void>
}

/**
 * Card expansível de uma senha do Cofre.
 * A senha permanece cifrada e oculta por padrão, sendo decifrada sob demanda ao revelar ou copiar.
 */
export function CartaoSenhaCofre({ entrada, chaveMestra, onExcluir }: CartaoSenhaCofreProps) {
  const idConteudo = useId()
  const idNovaSenha = useId()
  const [isAberta, setIsAberta] = useState(false)
  const [senhaRevelada, setSenhaRevelada] = useState<{ iv: string; valor: string } | null>(null)
  const senhaVisivel = senhaRevelada?.iv === entrada.senhaCifrada.iv ? senhaRevelada.valor : null
  const [copiado, setCopiado] = useState<'senha' | 'email' | null>(null)
  const [editando, setEditando] = useState<CampoDoCartao | null>(null)
  const [isOcupado, setIsOcupado] = useState(false)
  const [erroSenha, setErroSenha] = useState<string | null>(null)
  const timerCopiaRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerCopiaRef.current !== null) {
        window.clearTimeout(timerCopiaRef.current)
      }
    }
  }, [])

  function handleAlternarCard() {
    if (isAberta) {
      setSenhaRevelada(null)
      if (editando === 'senha') setEditando(null)
    }
    setIsAberta(!isAberta)
  }

  async function handleAlternarVisibilidade() {
    if (senhaVisivel !== null) {
      setSenhaRevelada(null)
      return
    }
    setIsOcupado(true)
    try {
      const decifrada = await decifrarSenhaDoCofre(chaveMestra, entrada)
      setSenhaRevelada({ iv: entrada.senhaCifrada.iv, valor: decifrada })
    } catch {
      toast.error('Não foi possível decifrar esta senha.')
    } finally {
      setIsOcupado(false)
    }
  }

  async function handleCopiar(campo: 'senha' | 'email') {
    setIsOcupado(true)
    try {
      const texto =
        campo === 'email'
          ? entrada.email
          : (senhaVisivel ?? (await decifrarSenhaDoCofre(chaveMestra, entrada)))
      if (!navigator.clipboard?.writeText) {
        toast.error('A área de transferência não está disponível neste navegador.')
        return
      }
      await navigator.clipboard.writeText(texto)
      setCopiado(campo)
      toast(campo === 'senha' ? 'Senha copiada' : 'Email copiado')
      if (timerCopiaRef.current !== null) {
        window.clearTimeout(timerCopiaRef.current)
      }
      timerCopiaRef.current = window.setTimeout(() => {
        setCopiado(null)
      }, 2000)
    } catch {
      toast.error(`Não foi possível copiar ${campo === 'senha' ? 'a senha' : 'o email'}.`)
    } finally {
      setIsOcupado(false)
    }
  }

  async function handleSalvar(campo: 'titulo' | 'email', valor: string) {
    setEditando(null)
    try {
      if (campo === 'titulo') await editarTituloNoCofre(chaveMestra, entrada, valor)
      else await editarEmailNoCofre(chaveMestra, entrada, valor)
    } catch (falha) {
      toast.error(
        falha instanceof ErroDeValidacao ? falha.message : 'Não foi possível salvar a alteração.',
      )
    }
  }

  function handleEditarSenha() {
    setSenhaRevelada(null)
    setErroSenha(null)
    setEditando('senha')
  }

  async function handleSalvarSenha(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (isOcupado) return
    const senha = new FormData(evento.currentTarget).get('senha')
    if (typeof senha !== 'string') return

    setErroSenha(null)
    setIsOcupado(true)
    try {
      await editarSenhaNoCofre(chaveMestra, entrada.id, senha)
      setCopiado((campo) => (campo === 'senha' ? null : campo))
      setEditando(null)
      toast('Senha atualizada no cofre')
    } catch (falha) {
      setErroSenha(
        falha instanceof ErroDeValidacao
          ? falha.message
          : 'Não foi possível salvar a senha. Tente novamente.',
      )
    } finally {
      setIsOcupado(false)
    }
  }

  const avisoEmail = avisoDeEmail(entrada.email)
  const isRevelada = senhaVisivel !== null

  return (
    <article className="overflow-hidden rounded-lg border border-pauta bg-papel">
      <div className="relative flex items-center gap-1 px-4 py-2 transition-colors hover:bg-secondary/45 motion-reduce:transition-none">
        {editando === 'titulo' ? (
          <CampoEditavel
            valorInicial={entrada.origem}
            rotulo={`Título de ${entrada.origem}`}
            onSalvar={(valor) => void handleSalvar('titulo', valor)}
            onCancelar={() => setEditando(null)}
            className="text-[0.9375rem] font-medium"
          />
        ) : (
          <>
            {/* O `after` cobre a faixa inteira: clicar em qualquer ponto abre ou recolhe. */}
            <button
              type="button"
              aria-expanded={isAberta}
              aria-controls={idConteudo}
              onClick={handleAlternarCard}
              disabled={editando === 'senha' && isOcupado}
              className="min-w-0 py-1.5 text-left text-[0.9375rem] font-medium text-tinta outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-caneta"
            >
              <span className="block truncate">{entrada.origem}</span>
            </button>
            <button
              type="button"
              aria-label={`Editar título de ${entrada.origem}`}
              onClick={() => setEditando('titulo')}
              disabled={editando === 'senha' && isOcupado}
              className={cn(CLASSES_DO_LAPIS, 'relative z-10')}
            >
              <Pencil aria-hidden className="size-3.5" />
            </button>
          </>
        )}
        <ChevronDown
          aria-hidden
          className={cn(
            'pointer-events-none ml-auto size-4 shrink-0 text-grafite transition-transform duration-200 motion-reduce:transition-none',
            isAberta && 'rotate-180',
          )}
        />
      </div>

      <ConteudoRecolhivel id={idConteudo} isAberta={isAberta}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-pauta px-4 pt-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="text-sm text-grafite">Email:</span>
            {editando === 'email' ? (
              <CampoEditavel
                valorInicial={entrada.email}
                rotulo={`Email de ${entrada.origem}`}
                inputMode="email"
                onSalvar={(valor) => void handleSalvar('email', valor)}
                onCancelar={() => setEditando(null)}
                className="text-sm"
              />
            ) : entrada.email ? (
              <>
                <span className="min-w-0 text-sm break-all text-tinta">{entrada.email}</span>
                <button
                  type="button"
                  aria-label={`Editar email de ${entrada.origem}`}
                  onClick={() => setEditando('email')}
                  disabled={editando === 'senha' && isOcupado}
                  className={CLASSES_DO_LAPIS}
                >
                  <Pencil aria-hidden className="size-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setEditando('email')}
                disabled={editando === 'senha' && isOcupado}
                className="h-7 rounded-md px-1 text-sm text-grafite underline-offset-4 hover:text-tinta hover:underline focus-visible:outline-2 focus-visible:outline-caneta"
              >
                Adicionar email
              </button>
            )}
          </div>
          {entrada.email && editando !== 'email' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleCopiar('email')}
              disabled={isOcupado}
              className="ml-auto h-7 rounded-full px-4 text-xs font-medium"
            >
              {copiado === 'email' ? (
                <>
                  <Check aria-hidden className="size-3.5" /> Copiado
                </>
              ) : (
                'Copiar Email'
              )}
            </Button>
          )}
          {avisoEmail && editando !== 'email' && (
            <p role="status" className="w-full text-xs text-grafite">
              {avisoEmail}
            </p>
          )}
        </div>
        {editando === 'senha' ? (
          <form
            onSubmit={(evento) => void handleSalvarSenha(evento)}
            onKeyDown={(evento) => {
              if (evento.key === 'Escape' && !isOcupado) {
                evento.preventDefault()
                setEditando(null)
              }
            }}
            className="flex flex-wrap items-center gap-2.5 px-4 py-3"
          >
            <label htmlFor={idNovaSenha} className="text-sm text-grafite">
              Nova senha
            </label>
            <input
              id={idNovaSenha}
              name="senha"
              type="password"
              autoComplete="new-password"
              autoFocus
              disabled={isOcupado}
              aria-invalid={erroSenha ? true : undefined}
              aria-describedby={erroSenha ? `${idNovaSenha}-erro` : undefined}
              onChange={() => setErroSenha(null)}
              className="min-w-32 flex-1 rounded-md bg-secondary/75 px-2 py-1 text-sm text-tinta outline-none focus-visible:ring-2 focus-visible:ring-caneta disabled:opacity-50"
            />
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isOcupado}
              onClick={() => setEditando(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" size="sm" disabled={isOcupado}>
              {isOcupado ? 'Salvando...' : 'Salvar senha'}
            </Button>
            {erroSenha && (
              <p
                id={`${idNovaSenha}-erro`}
                role="alert"
                className="w-full text-sm text-destructive"
              >
                {erroSenha}
              </p>
            )}
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="text-sm text-grafite">Senha:</span>
              <span
                data-testid="valor-senha"
                className={cn(
                  'text-sm',
                  isRevelada
                    ? 'font-mono break-all text-tinta select-all'
                    : 'tracking-[0.2em] text-tinta select-none',
                )}
              >
                {isRevelada ? senhaVisivel : '••••••••••••'}
              </span>
              <button
                type="button"
                aria-label={`Editar senha de ${entrada.origem}`}
                onClick={handleEditarSenha}
                disabled={isOcupado}
                className={CLASSES_DO_LAPIS}
              >
                <Pencil aria-hidden className="size-3.5" />
              </button>
              <button
                type="button"
                aria-label={isRevelada ? 'Ocultar senha' : 'Mostrar senha'}
                onClick={() => void handleAlternarVisibilidade()}
                disabled={isOcupado}
                className="flex size-7 items-center justify-center rounded-md text-grafite transition-colors hover:bg-secondary hover:text-tinta focus-visible:outline-2 focus-visible:outline-caneta disabled:opacity-50"
              >
                {isRevelada ? (
                  <Eye aria-hidden className="size-4" />
                ) : (
                  <EyeOff aria-hidden className="size-4" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <BotaoExcluirSenha
                key={String(isAberta)}
                rotulo={`Excluir senha de ${entrada.origem}`}
                isDesabilitado={isOcupado}
                onExcluir={() => onExcluir(entrada.id)}
              />

              <Button
                type="button"
                size="sm"
                onClick={() => void handleCopiar('senha')}
                disabled={isOcupado}
                className="h-7 rounded-full px-4 text-xs font-medium"
              >
                {copiado === 'senha' ? (
                  <>
                    <Check aria-hidden className="size-3.5" /> Copiada
                  </>
                ) : (
                  'Copiar Senha'
                )}
              </Button>
            </div>
          </div>
        )}
      </ConteudoRecolhivel>
    </article>
  )
}
