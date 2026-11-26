import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, ChevronRight, type LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router'
import { cn } from 'cn'
import { classesDoItemDaBarra } from '@/app/estilo-item-da-barra'
import { RodaDaBarra, type SetorDaRoda } from '@/app/roda-da-barra/roda-da-barra'
import type { ControleDaRoda, IdDaRoda } from '@/app/roda-da-barra/use-roda-da-barra'
import { SeletorTemaDaRoda } from '@/app/roda-da-barra/seletor-tema-da-roda'
import { useTelaEstreita } from '@/hooks/use-tela-estreita'

interface ItemComRodaProps {
  id: IdDaRoda
  nome: string
  icone: LucideIcon
  setores: SetorDaRoda[]
  isRecolhida: boolean
  /** Lembrete visível com a roda fechada: bolinha laranja no ícone. */
  aviso?: string
  controle: ControleDaRoda
}

/**
 * Item da barra que abre uma roda de destinos: com o mouse por cima (o hover vale também sobre a
 * roda, que é filha no React), por clique/toque ou pelo teclado. Fica destacado quando a página
 * atual é um dos seus setores.
 */
export function ItemComRoda({
  id,
  nome,
  icone: Icone,
  setores,
  isRecolhida,
  aviso,
  controle,
}: ItemComRodaProps) {
  const navigate = useNavigate()
  const botaoRef = useRef<HTMLButtonElement>(null)
  const [isSeletorDeTemaAberto, setIsSeletorDeTemaAberto] = useState(false)
  const [posicaoMobile, setPosicaoMobile] = useState<{ top: number; left: number } | null>(null)
  const isAberta = controle.aberta?.id === id
  // Só um dos dois menus existe no DOM: o de celular em tela estreita, a roda no computador.
  const isTelaEstreita = useTelaEstreita()
  const isAtiva = setores.some((setor) => setor.isAtiva)

  useLayoutEffect(() => {
    if (!isAberta || !isTelaEstreita) {
      setPosicaoMobile(null)
      return
    }

    function handleReposicionar() {
      const ancora = botaoRef.current
      if (!ancora) return
      const retangulo = ancora.getBoundingClientRect()
      const largura = Math.min(224, window.innerWidth - 16)
      setPosicaoMobile({
        top: retangulo.bottom + 4,
        left: Math.max(8, Math.min(retangulo.left, window.innerWidth - largura - 8)),
      })
    }

    handleReposicionar()
    window.addEventListener('resize', handleReposicionar)
    window.addEventListener('scroll', handleReposicionar, true)
    return () => {
      window.removeEventListener('resize', handleReposicionar)
      window.removeEventListener('scroll', handleReposicionar, true)
    }
  }, [isAberta, isTelaEstreita])

  function handleEntrar(evento: PointerEvent<HTMLDivElement>) {
    if (evento.pointerType === 'mouse') controle.handleEntrarComMouse(id)
  }

  function handleSair(evento: PointerEvent<HTMLDivElement>) {
    if (evento.pointerType === 'mouse') controle.handleSairComMouse()
  }

  function handleClicar(evento: MouseEvent<HTMLButtonElement>) {
    const nativo = evento.nativeEvent as globalThis.PointerEvent
    controle.handleClicar(id, nativo.pointerType === 'mouse')
  }

  function handleTecla(evento: KeyboardEvent<HTMLButtonElement>) {
    if (evento.key === 'Enter' || evento.key === ' ' || evento.key === 'ArrowRight') {
      evento.preventDefault()
      controle.handleAbrirPeloTeclado(id)
    } else if (evento.key === 'Escape' && isAberta) {
      evento.preventDefault()
      controle.handleFechar()
    }
  }

  function handleFechar(isDevolverFoco: boolean) {
    controle.handleFechar()
    if (isDevolverFoco) botaoRef.current?.focus()
  }

  function handleEscolherSetor(para?: string, isTema?: boolean) {
    if (isTema) {
      setIsSeletorDeTemaAberto((isAberto) => !isAberto)
      return
    }
    if (para) {
      navigate(para)
      controle.handleFechar()
    }
  }

  return (
    <div onPointerEnter={handleEntrar} onPointerLeave={handleSair}>
      <button
        ref={botaoRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isAberta}
        aria-description={aviso}
        onClick={handleClicar}
        onKeyDown={handleTecla}
        className={cn(
          classesDoItemDaBarra(isAtiva, isRecolhida),
          isAberta && !isAtiva && 'bg-barra-realce text-barra-texto',
        )}
      >
        <span className="relative shrink-0">
          <Icone aria-hidden className="size-4" />
          {aviso && (
            <span
              aria-hidden
              data-aviso
              className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-alerta ring-2 ring-barra"
            />
          )}
        </span>
        <span
          className={cn(
            'transition-opacity duration-200 motion-reduce:transition-none',
            isRecolhida && 'opacity-0',
          )}
        >
          {nome}
        </span>
        <ChevronRight
          aria-hidden
          className={cn(
            'ml-auto size-3.5 shrink-0 transition-[opacity,translate] duration-200 motion-reduce:transition-none',
            isAtiva ? 'text-primary-foreground/80' : 'text-barra-suave',
            isAberta && 'translate-x-0.5',
            isRecolhida && 'opacity-0',
            'max-sm:hidden',
          )}
        />
        <ChevronDown
          aria-hidden
          className={cn(
            'ml-auto hidden size-3.5 shrink-0 transition-transform duration-200 motion-reduce:transition-none max-sm:block',
            isAtiva ? 'text-primary-foreground/80' : 'text-barra-suave',
            isAberta && 'rotate-180',
            isRecolhida && 'opacity-0',
          )}
        />
      </button>
      {isAberta &&
        isTelaEstreita &&
        posicaoMobile &&
        createPortal(
          <div
            data-menu-mobile-da-barra=""
            role="menu"
            aria-label={nome}
            aria-orientation="vertical"
            style={{
              top: posicaoMobile.top,
              left: posicaoMobile.left,
              width: 'min(14rem, calc(100vw - 1rem))',
            }}
            className="fixed z-[60] flex max-h-[calc(100dvh-1rem)] flex-col gap-0.5 overflow-y-auto rounded-lg border border-barra-borda bg-popover p-1 text-popover-foreground shadow-lg sm:hidden"
          >
            {setores.map(
              ({
                nome: nomeSetor,
                icone: IconeSetor,
                para,
                isTema,
                isAtiva: isSetorAtivo,
                selo,
                aviso,
              }) =>
                isTema ? (
                  <div key={nomeSetor} className="relative">
                    <button
                      type="button"
                      role="menuitem"
                      aria-haspopup="dialog"
                      aria-label={nomeSetor}
                      aria-expanded={isSeletorDeTemaAberto}
                      onClick={() => handleEscolherSetor(para, isTema)}
                      className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-caneta"
                    >
                      <IconeSetor aria-hidden className="size-4" />
                      {nomeSetor}
                    </button>
                    {isSeletorDeTemaAberto && <SeletorTemaDaRoda className="mt-1" />}
                  </div>
                ) : (
                  <button
                    key={nomeSetor}
                    type="button"
                    role="menuitem"
                    aria-label={nomeSetor}
                    aria-current={isSetorAtivo ? 'page' : undefined}
                    aria-description={
                      aviso ?? (selo ? `${selo} ${selo === 1 ? 'item' : 'itens'}` : undefined)
                    }
                    onClick={() => handleEscolherSetor(para, isTema)}
                    className={cn(
                      'flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-caneta',
                      isSetorAtivo && 'bg-accent font-semibold text-violeta-profundo',
                    )}
                  >
                    <IconeSetor aria-hidden className="size-4" />
                    {nomeSetor}
                    {selo && selo > 0 && (
                      <span className="ml-auto text-xs text-muted-foreground">{selo}</span>
                    )}
                    {aviso && (
                      <span aria-hidden className="ml-auto size-2 rounded-full bg-alerta" />
                    )}
                  </button>
                ),
            )}
          </div>,
          document.body,
        )}
      {isAberta && !isTelaEstreita && controle.aberta && (
        <RodaDaBarra
          nome={nome}
          setores={setores}
          ancoraRef={botaoRef}
          origem={controle.aberta.origem}
          onFechar={handleFechar}
          onTravar={controle.handleTravar}
        />
      )}
    </div>
  )
}
