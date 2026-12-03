import { useCallback, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'

const SUPERFICIE = '[data-alvo-menu-de-acoes]'
const OUTROS_CONTROLES =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"]), ' +
  'a[href]:not([data-link-do-menu]), [role="link"]:not([data-link-do-menu]), ' +
  '[role="menu"], [data-sem-menu-de-acoes]'

interface PosicaoDoMenu {
  x: number
  y: number
  container: HTMLElement | null
}

interface FocoDoMenu {
  foco: HTMLElement
  superficie: HTMLElement
}

function podeAbrir(evento: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) {
  const { target, currentTarget } = evento
  return (
    !evento.defaultPrevented &&
    target instanceof Element &&
    target.closest(SUPERFICIE) === currentTarget &&
    !target.closest(OUTROS_CONTROLES) &&
    !window.getSelection()?.toString()
  )
}

/** Use no elemento que representa o registro, inclusive quando o menu fica num filho. */
export function useMenuDeAcoes(habilitado = true) {
  const [isAberto, setIsAberto] = useState(false)
  const [posicao, setPosicao] = useState<PosicaoDoMenu>()
  const focoDoContexto = useRef<FocoDoMenu>(null)
  const cancelarRetornoDoFoco = useRef(false)

  const fechar = useCallback(() => {
    setIsAberto(false)
  }, [])

  // O modo de seleção pode desmontar o menu antes do próximo clique.
  if (!habilitado && isAberto) setIsAberto(false)

  function abrirNoContexto(x: number, y: number, superficie: HTMLElement) {
    const ativo = document.activeElement
    const foco = ativo instanceof HTMLElement && superficie.contains(ativo) ? ativo : superficie
    focoDoContexto.current = { foco, superficie }
    cancelarRetornoDoFoco.current = false
    setPosicao({ x, y, container: superficie.closest('[role="dialog"], [role="alertdialog"]') })
    setIsAberto(true)
  }

  function handleContextMenu(evento: MouseEvent<HTMLElement>) {
    if (!habilitado || !podeAbrir(evento)) return
    const nativo = evento.nativeEvent
    if ('pointerType' in nativo && nativo.pointerType && nativo.pointerType !== 'mouse') return
    evento.preventDefault()
    abrirNoContexto(evento.clientX, evento.clientY, evento.currentTarget)
  }

  function handleKeyDown(evento: KeyboardEvent<HTMLElement>) {
    const isAtalho = evento.key === 'ContextMenu' || (evento.shiftKey && evento.key === 'F10')
    if (!habilitado || !isAtalho || !podeAbrir(evento)) return
    evento.preventDefault()
    const alvo = evento.target as Element
    const limites = alvo.getBoundingClientRect()
    abrirNoContexto(limites.left, limites.bottom, evento.currentTarget)
  }

  return {
    alvo: {
      'data-alvo-menu-de-acoes': '',
      onContextMenu: handleContextMenu,
      onKeyDown: handleKeyDown,
    },
    isAberto: isAberto && habilitado,
    posicao,
    fechar,
    marcarInteracaoExterna() {
      if (focoDoContexto.current) cancelarRetornoDoFoco.current = true
    },
    restaurarFoco(evento: Event) {
      const retorno = focoDoContexto.current
      if (!retorno) return
      focoDoContexto.current = null
      if (evento.defaultPrevented) return
      evento.preventDefault()
      const { foco, superficie } = retorno
      if (cancelarRetornoDoFoco.current || !superficie.isConnected) return
      const destino =
        foco.isConnected && foco.tabIndex >= 0 && !foco.matches(':disabled')
          ? foco
          : superficie.querySelector<HTMLElement>(
              '[data-botao-menu-de-acoes], [data-retorno-menu-de-acoes]',
            )
      destino?.focus({ preventScroll: true })
    },
    transferirFoco(acao: () => void) {
      cancelarRetornoDoFoco.current = true
      acao()
    },
    mudarAberto(aberto: boolean) {
      if (aberto) {
        setPosicao(undefined)
        focoDoContexto.current = null
      }
      setIsAberto(aberto)
    },
  }
}

export type EstadoMenuDeAcoes = ReturnType<typeof useMenuDeAcoes>
