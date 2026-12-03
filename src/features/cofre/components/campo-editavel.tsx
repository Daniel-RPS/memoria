import { useRef, type KeyboardEvent } from 'react'
import { cn } from 'cn'

interface CampoEditavelProps {
  valorInicial: string
  rotulo: string
  onSalvar: (valor: string) => void
  onCancelar: () => void
  inputMode?: 'text' | 'email'
  className?: string
}

/** Campo no lugar do texto: Enter ou sair salva, Esc cancela. */
export function CampoEditavel({
  valorInicial,
  rotulo,
  onSalvar,
  onCancelar,
  inputMode = 'text',
  className,
}: CampoEditavelProps) {
  // Enter e Esc fecham o campo, e fechar dispara o blur: só a primeira saída vale.
  const isEncerradoRef = useRef(false)

  function encerrar(acao: () => void) {
    if (isEncerradoRef.current) return
    isEncerradoRef.current = true
    acao()
  }

  function handleKeyDown(evento: KeyboardEvent<HTMLInputElement>) {
    const { value } = evento.currentTarget
    if (evento.key === 'Enter' && !evento.nativeEvent.isComposing) {
      evento.preventDefault()
      encerrar(() => onSalvar(value))
    } else if (evento.key === 'Escape') {
      evento.preventDefault()
      encerrar(onCancelar)
    }
  }

  return (
    <input
      type="text"
      inputMode={inputMode}
      aria-label={rotulo}
      autoComplete="off"
      autoFocus
      defaultValue={valorInicial}
      onFocus={(evento) => evento.currentTarget.select()}
      onKeyDown={handleKeyDown}
      onBlur={(evento) => {
        const { value } = evento.currentTarget
        encerrar(() => onSalvar(value))
      }}
      className={cn(
        'min-w-0 flex-1 rounded-md bg-secondary/75 px-2 py-1 text-tinta outline-none focus-visible:ring-2 focus-visible:ring-caneta',
        className,
      )}
    />
  )
}
