import { cn } from 'cn'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useInRouterContext, useLocation } from 'react-router'
import type { EstadoMenuDeAcoes } from '@/hooks/use-menu-de-acoes'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

let fecharMenuAtual: (() => void) | undefined

const ContextoDoMenu = createContext<EstadoMenuDeAcoes | null>(null)

function useEstadoDoMenu() {
  const menu = useContext(ContextoDoMenu)
  if (menu === null) throw new Error('Use os componentes de ações dentro de MenuDeAcoes.')
  return menu
}

function FecharAoNavegar({ fechar }: { fechar: () => void }) {
  const rota = useLocation()
  const rotaDeAbertura = useRef(rota.key)

  useEffect(() => {
    if (rota.key !== rotaDeAbertura.current) fechar()
  }, [rota.key, fechar])

  return null
}

function CicloDoMenu({ isContextual, fechar }: { isContextual: boolean; fechar: () => void }) {
  const isNoRoteador = useInRouterContext()
  useEffect(() => {
    fecharMenuAtual?.()
    fecharMenuAtual = fechar
    return () => {
      if (fecharMenuAtual === fechar) fecharMenuAtual = undefined
    }
  }, [fechar])

  useEffect(() => {
    if (!isContextual) return
    function handleScroll(evento: Event) {
      const origem = evento.target
      if (origem instanceof Element && origem.closest('[role="menu"]')) return
      fechar()
    }
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', fechar)
    return () => {
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', fechar)
    }
  }, [isContextual, fechar])

  return isNoRoteador ? <FecharAoNavegar fechar={fechar} /> : null
}

/** O botão e o clique direito usam a mesma árvore Radix, inclusive os submenus. */
export function MenuDeAcoes({ menu, children }: { menu: EstadoMenuDeAcoes; children: ReactNode }) {
  const posicao = menu.isAberto ? menu.posicao : undefined
  return (
    <ContextoDoMenu.Provider value={menu}>
      <DropdownMenu open={menu.isAberto} onOpenChange={menu.mudarAberto} modal={false}>
        {children}
        {posicao &&
          createPortal(
            <DropdownMenuTrigger
              key={`${posicao.x}:${posicao.y}`}
              id={undefined}
              aria-controls={undefined}
              tabIndex={-1}
              aria-hidden="true"
              className="pointer-events-none invisible fixed size-0 p-0"
              style={{ left: posicao.x, top: posicao.y }}
            />,
            document.body,
          )}
        {menu.isAberto && <CicloDoMenu isContextual={!!posicao} fechar={menu.fechar} />}
      </DropdownMenu>
    </ContextoDoMenu.Provider>
  )
}

export function GatilhoMenuDeAcoes(props: ComponentProps<typeof DropdownMenuTrigger>) {
  const menu = useEstadoDoMenu()
  // Refaça a âncora do botão quando a âncora invisível sair do portal.
  return (
    <DropdownMenuTrigger
      key={menu.isAberto && menu.posicao ? 'cursor' : 'botao'}
      data-botao-menu-de-acoes=""
      {...props}
    />
  )
}

export function ConteudoMenuDeAcoes({
  className,
  onCloseAutoFocus,
  onInteractOutside,
  ...props
}: ComponentProps<typeof DropdownMenuContent>) {
  const menu = useEstadoDoMenu()
  const posicao = menu.posicao
  return (
    <DropdownMenuContent
      align="end"
      collisionPadding={8}
      {...props}
      {...(posicao && {
        align: 'start',
        sideOffset: 2,
        container: posicao.container,
        'aria-labelledby': undefined,
        'aria-label': props['aria-label'] ?? 'Mais ações',
      })}
      className={cn(
        'max-w-(--radix-dropdown-menu-content-available-width) motion-reduce:animate-none',
        className,
      )}
      onInteractOutside={(evento) => {
        menu.marcarInteracaoExterna()
        onInteractOutside?.(evento)
      }}
      onCloseAutoFocus={(evento) => {
        onCloseAutoFocus?.(evento)
        menu.restaurarFoco(evento)
      }}
    />
  )
}
