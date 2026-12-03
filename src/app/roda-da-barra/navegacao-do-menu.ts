import { useEffect, type RefObject } from 'react'

const SETORES_DISPONIVEIS = '[role="menuitem"]:not(:disabled)'

export function focarPrimeiroSetor(menu: HTMLElement | null) {
  menu?.querySelector<HTMLElement>(SETORES_DISPONIVEIS)?.focus()
}

/** ↓/→ avança, ↑/← volta, Home/End às pontas. Devolve se a tecla moveu o foco. */
export function moverFocoNoMenu(menu: HTMLElement | null, tecla: string) {
  const botoes = [...(menu?.querySelectorAll<HTMLElement>(SETORES_DISPONIVEIS) ?? [])]
  const atual = botoes.indexOf(document.activeElement as HTMLElement)
  const total = botoes.length
  const proximo = {
    ArrowDown: atual + 1,
    ArrowRight: atual + 1,
    ArrowUp: atual - 1,
    ArrowLeft: atual - 1,
    Home: 0,
    End: total - 1,
  }[tecla]
  if (proximo === undefined || total === 0) return false
  botoes[(proximo + total) % total]?.focus()
  return true
}

/** Clicar ou tocar fora do menu e do item que o abriu fecha. */
export function useFecharAoApertarFora(
  caixaRef: RefObject<HTMLElement | null>,
  ancoraRef: RefObject<HTMLElement | null>,
  onFechar: (isDevolverFoco: boolean) => void,
) {
  useEffect(() => {
    function handleApertarFora(evento: PointerEvent) {
      const alvo = evento.target as Node
      if (caixaRef.current?.contains(alvo) || ancoraRef.current?.contains(alvo)) return
      onFechar(false)
    }
    document.addEventListener('pointerdown', handleApertarFora)
    return () => document.removeEventListener('pointerdown', handleApertarFora)
  }, [caixaRef, ancoraRef, onFechar])
}
