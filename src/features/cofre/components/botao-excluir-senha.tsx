import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'

interface BotaoExcluirSenhaProps {
  rotulo: string
  isDesabilitado?: boolean
  onExcluir: () => Promise<void>
}

/** Lixeira que pede confirmação ali mesmo. */
export function BotaoExcluirSenha({ rotulo, isDesabilitado, onExcluir }: BotaoExcluirSenhaProps) {
  const [isConfirmando, setIsConfirmando] = useState(false)
  const [isExcluindo, setIsExcluindo] = useState(false)

  async function handleConfirmar() {
    setIsExcluindo(true)
    try {
      await onExcluir()
      toast('Senha removida do cofre')
    } catch {
      toast.error('Não foi possível excluir o registro.')
    } finally {
      setIsExcluindo(false)
    }
  }

  if (isConfirmando) {
    return (
      <div className="flex items-center gap-1.5">
        <Button
          type="button"
          size="xs"
          variant="destructive"
          onClick={() => void handleConfirmar()}
          disabled={isExcluindo}
        >
          Confirmar
        </Button>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => setIsConfirmando(false)}
          disabled={isExcluindo}
        >
          Cancelar
        </Button>
      </div>
    )
  }

  return (
    <button
      type="button"
      aria-label={rotulo}
      onClick={() => setIsConfirmando(true)}
      disabled={isDesabilitado}
      className="flex size-7 items-center justify-center rounded-md text-grafite transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-caneta disabled:opacity-50 motion-reduce:transition-none"
    >
      <Trash2 aria-hidden className="size-3.5" />
    </button>
  )
}
