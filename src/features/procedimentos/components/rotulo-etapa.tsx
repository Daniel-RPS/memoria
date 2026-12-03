import { useState, useRef, useEffect, type KeyboardEvent } from 'react'
import { cn } from 'cn'
import { Pencil, Trash2 } from 'lucide-react'
import { ConteudoMenuDeAcoes, MenuDeAcoes } from '@/components/menu-de-acoes'
import { type EstadoMenuDeAcoes } from '@/hooks/use-menu-de-acoes'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { rotuloDaEtapa } from '@/domain/procedimentos'

interface RotuloEtapaProps {
  id: string
  numero: number
  valor?: string
  onChange: (novo: string) => void
  menu: EstadoMenuDeAcoes
  onExcluir: () => void
  variante?: 'lista' | 'cartao'
}

/**
 * Rótulo da etapa ("Etapa N" ou nome personalizado).
 * Clicar transforma num input de texto. Enter ou blur confirma; Esc cancela.
 */
export function RotuloEtapa({
  id,
  numero,
  valor,
  onChange,
  menu,
  onExcluir,
  variante = 'lista',
}: RotuloEtapaProps) {
  const [isEditando, setIsEditando] = useState(false)
  const [rascunho, setRascunho] = useState(valor ?? '')
  const inputRef = useRef<HTMLInputElement>(null)
  const isRenomeandoPeloMenuRef = useRef(false)

  const padrao = `Etapa ${numero}`
  const textoExibido = rotuloDaEtapa(numero, valor)

  function iniciarEdicao() {
    setRascunho(valor ?? '')
    setIsEditando(true)
  }

  useEffect(() => {
    if (isEditando) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [isEditando])

  function confirmar() {
    setIsEditando(false)
    const limpo = rascunho.trim()
    onChange(limpo)
  }

  function cancelar() {
    setIsEditando(false)
    setRascunho(valor ?? '')
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      confirmar()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      cancelar()
    }
  }

  return (
    <>
      {isEditando ? (
        <input
          ref={inputRef}
          type="text"
          maxLength={40}
          value={rascunho}
          placeholder={padrao}
          onChange={(e) => setRascunho(e.target.value)}
          onBlur={confirmar}
          onKeyDown={handleKeyDown}
          className={cn(
            'rounded border border-caneta/50 bg-background px-1 outline-none focus:ring-1 focus:ring-caneta',
            variante === 'cartao'
              ? 'h-5 text-xs text-grafite'
              : 'h-6 w-28 text-xs leading-5 text-grafite',
          )}
        />
      ) : (
        <label
          htmlFor={id}
          onClick={iniciarEdicao}
          title="Clique para renomear a etapa"
          className={cn(
            'cursor-pointer rounded px-1 text-left text-xs text-grafite tabular-nums transition-colors hover:bg-accent hover:text-tinta focus-within:outline-2 focus-within:outline-caneta',
            variante === 'cartao'
              ? 'py-0.5'
              : 'w-24 shrink-0 pt-[7px] pb-1.5 leading-5 whitespace-nowrap',
          )}
        >
          {variante === 'cartao' ? (
            textoExibido
          ) : (
            <span className="block truncate">{textoExibido}</span>
          )}
        </label>
      )}
      <MenuDeAcoes menu={menu}>
        <ConteudoMenuDeAcoes
          aria-label={`Ações da etapa ${numero}`}
          className="w-auto"
          onCloseAutoFocus={(evento) => {
            if (!isRenomeandoPeloMenuRef.current) return
            isRenomeandoPeloMenuRef.current = false
            evento.preventDefault()
            requestAnimationFrame(iniciarEdicao)
          }}
        >
          <DropdownMenuItem
            onSelect={() => {
              isRenomeandoPeloMenuRef.current = true
            }}
            disabled={isEditando}
          >
            <Pencil /> Renomear etapa
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onExcluir} variant="destructive">
            <Trash2 /> Excluir etapa
          </DropdownMenuItem>
        </ConteudoMenuDeAcoes>
      </MenuDeAcoes>
    </>
  )
}
