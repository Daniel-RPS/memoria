import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Eye, EyeOff, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from 'cn'
import { ConteudoRecolhivel } from '@/components/secao-recolhivel'
import { Button } from '@/components/ui/button'
import { decifrarSenhaDoCofre, type EntradaDoCofre } from '@/db/repositories/cofre-repository'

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
  const [isAberta, setIsAberta] = useState(false)
  const [senhaVisivel, setSenhaVisivel] = useState<string | null>(null)
  const [isCopiada, setIsCopiada] = useState(false)
  const [isConfirmandoExclusao, setIsConfirmandoExclusao] = useState(false)
  const [isOcupado, setIsOcupado] = useState(false)
  const timerCopiaRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerCopiaRef.current !== null) {
        window.clearTimeout(timerCopiaRef.current)
      }
    }
  }, [])

  function handleAlternarCard() {
    setIsAberta((aberta) => {
      if (aberta) {
        setSenhaVisivel(null)
        setIsConfirmandoExclusao(false)
      }
      return !aberta
    })
  }

  async function handleAlternarVisibilidade() {
    if (senhaVisivel !== null) {
      setSenhaVisivel(null)
      return
    }
    setIsOcupado(true)
    try {
      const decifrada = await decifrarSenhaDoCofre(chaveMestra, entrada)
      setSenhaVisivel(decifrada)
    } catch {
      toast.error('Não foi possível decifrar esta senha.')
    } finally {
      setIsOcupado(false)
    }
  }

  async function handleCopiar() {
    setIsOcupado(true)
    try {
      const texto = senhaVisivel ?? (await decifrarSenhaDoCofre(chaveMestra, entrada))
      if (!navigator.clipboard?.writeText) {
        toast.error('A área de transferência não está disponível neste navegador.')
        return
      }
      await navigator.clipboard.writeText(texto)
      setIsCopiada(true)
      toast('Senha copiada')
      if (timerCopiaRef.current !== null) {
        window.clearTimeout(timerCopiaRef.current)
      }
      timerCopiaRef.current = window.setTimeout(() => {
        setIsCopiada(false)
      }, 2000)
    } catch {
      toast.error('Não foi possível copiar a senha.')
    } finally {
      setIsOcupado(false)
    }
  }

  async function handleConfirmarExclusao() {
    setIsOcupado(true)
    try {
      await onExcluir(entrada.id)
      toast('Senha removida do cofre')
    } catch {
      toast.error('Não foi possível excluir o registro.')
    } finally {
      setIsOcupado(false)
    }
  }

  const isRevelada = senhaVisivel !== null

  return (
    <article className="overflow-hidden rounded-lg border border-pauta bg-papel">
      <button
        type="button"
        aria-expanded={isAberta}
        aria-controls={idConteudo}
        onClick={handleAlternarCard}
        className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-secondary/45 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-caneta motion-reduce:transition-none"
      >
        <span className="min-w-0 truncate text-[0.9375rem] font-medium text-tinta">
          {entrada.origem}
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            'size-4 shrink-0 text-grafite transition-transform duration-200 motion-reduce:transition-none',
            isAberta && 'rotate-180',
          )}
        />
      </button>

      <ConteudoRecolhivel id={idConteudo} isAberta={isAberta}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-pauta px-4 py-3">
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
            {isConfirmandoExclusao ? (
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  size="xs"
                  variant="destructive"
                  onClick={() => void handleConfirmarExclusao()}
                  disabled={isOcupado}
                >
                  Confirmar
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => setIsConfirmandoExclusao(false)}
                  disabled={isOcupado}
                >
                  Cancelar
                </Button>
              </div>
            ) : (
              <button
                type="button"
                aria-label={`Excluir senha de ${entrada.origem}`}
                onClick={() => setIsConfirmandoExclusao(true)}
                disabled={isOcupado}
                className="flex size-7 items-center justify-center rounded-md text-grafite transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-caneta disabled:opacity-50"
              >
                <Trash2 aria-hidden className="size-3.5" />
              </button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={() => void handleCopiar()}
              disabled={isOcupado}
              className="h-7 rounded-full px-4 text-xs font-medium"
            >
              {isCopiada ? (
                <>
                  <Check aria-hidden className="size-3.5" /> Copiada
                </>
              ) : (
                'Copiar Senha'
              )}
            </Button>
          </div>
        </div>
      </ConteudoRecolhivel>
    </article>
  )
}
