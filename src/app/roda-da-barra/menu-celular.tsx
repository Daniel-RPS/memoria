import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router'
import { cn } from 'cn'
import {
  focarPrimeiroSetor,
  moverFocoNoMenu,
  useFecharAoApertarFora,
} from '@/app/roda-da-barra/navegacao-do-menu'
import type { SetorDaRoda } from '@/app/roda-da-barra/roda-da-barra'
import { SeletorTemaDaRoda } from '@/app/roda-da-barra/seletor-tema-da-roda'
import type { OrigemDaRoda } from '@/app/roda-da-barra/use-roda-da-barra'

const MARGEM_DA_TELA = 8
const VAO_DO_BOTAO = 4
const LARGURA_DO_MENU = 224
/** Cabem os quatro destinos; em tela mais baixa o menu sobe em vez de sumir. */
const ALTURA_MINIMA = 176

function calcularPosicao(ancora: HTMLElement) {
  const retangulo = ancora.getBoundingClientRect()
  const largura = Math.min(LARGURA_DO_MENU, window.innerWidth - 2 * MARGEM_DA_TELA)
  const topoMaximo = window.innerHeight - MARGEM_DA_TELA - ALTURA_MINIMA
  const top = Math.max(MARGEM_DA_TELA, Math.min(retangulo.bottom + VAO_DO_BOTAO, topoMaximo))
  return {
    top,
    left: Math.max(
      MARGEM_DA_TELA,
      Math.min(retangulo.left, window.innerWidth - largura - MARGEM_DA_TELA),
    ),
    width: largura,
    maxHeight: window.innerHeight - top - MARGEM_DA_TELA,
  }
}

interface MenuCelularProps {
  nome: string
  setores: SetorDaRoda[]
  /** Item da barra que abriu o menu: dá a posição e recebe o foco de volta. */
  ancoraRef: RefObject<HTMLElement | null>
  origem: OrigemDaRoda
  onFechar: (isDevolverFoco: boolean) => void
  /** Seletor de tema aberto: o menu não fecha quando o mouse sai. */
  onTravar: (isTravar: boolean) => void
}

/** Destinos em lista abaixo do item da barra, no lugar da roda, em telas estreitas. */
export function MenuCelular({
  nome,
  setores,
  ancoraRef,
  origem,
  onFechar,
  onTravar,
}: MenuCelularProps) {
  const navigate = useNavigate()
  const menuRef = useRef<HTMLDivElement>(null)
  const botaoDoTemaRef = useRef<HTMLButtonElement>(null)
  const [posicao, setPosicao] = useState<ReturnType<typeof calcularPosicao> | null>(null)
  const [isTemaAberto, setIsTemaAberto] = useState(false)
  const isPosicionado = posicao !== null

  useLayoutEffect(() => {
    const ancora = ancoraRef.current
    if (!ancora) return
    const handleReposicionar = () => setPosicao(calcularPosicao(ancora))
    handleReposicionar()
    window.addEventListener('resize', handleReposicionar)
    window.addEventListener('scroll', handleReposicionar, true)
    return () => {
      window.removeEventListener('resize', handleReposicionar)
      window.removeEventListener('scroll', handleReposicionar, true)
    }
  }, [ancoraRef])

  useEffect(() => {
    if (origem === 'teclado' && isPosicionado) focarPrimeiroSetor(menuRef.current)
  }, [origem, isPosicionado])

  useEffect(() => {
    onTravar(isTemaAberto)
  }, [isTemaAberto, onTravar])
  useEffect(() => () => onTravar(false), [onTravar])

  useFecharAoApertarFora(menuRef, ancoraRef, onFechar)

  function handleEscolher(setor: SetorDaRoda) {
    if (setor.isTema) {
      setIsTemaAberto((isAberto) => !isAberto)
      return
    }
    if (!setor.para) return
    navigate(setor.para)
    onFechar(false)
  }

  function handleTecla(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key === 'Escape') {
      evento.preventDefault()
      if (isTemaAberto) {
        setIsTemaAberto(false)
        botaoDoTemaRef.current?.focus()
        return
      }
      onFechar(true)
      return
    }
    // Dentro do seletor de tema, as setas não percorrem os destinos.
    if (evento.target instanceof Element && evento.target.closest('[role="dialog"]')) return
    if (moverFocoNoMenu(menuRef.current, evento.key)) evento.preventDefault()
  }

  // O foco saiu do menu (Tab) para fora dele e do item: fecha.
  function handlePerderFoco(evento: FocusEvent<HTMLDivElement>) {
    const destino = evento.relatedTarget
    if (!destino) return
    if (menuRef.current?.contains(destino) || ancoraRef.current?.contains(destino)) return
    onFechar(false)
  }

  if (!posicao) return null

  return createPortal(
    <div
      ref={menuRef}
      data-menu-mobile-da-barra=""
      role="menu"
      aria-label={nome}
      aria-orientation="vertical"
      onKeyDown={handleTecla}
      onBlur={handlePerderFoco}
      style={posicao}
      className="fixed z-[60] flex flex-col gap-0.5 overflow-y-auto rounded-lg border border-barra-borda bg-popover p-1 text-popover-foreground shadow-lg"
    >
      {setores.map((setor) => {
        const Icone = setor.icone
        const selo = setor.selo && setor.selo > 0 ? setor.selo : undefined
        const textoDoSelo = selo ? `${selo} ${selo === 1 ? 'item' : 'itens'}` : undefined
        return (
          <div key={setor.nome} role="none" className="shrink-0">
            <button
              ref={setor.isTema ? botaoDoTemaRef : undefined}
              type="button"
              role="menuitem"
              aria-label={setor.nome}
              aria-current={setor.isAtiva ? 'page' : undefined}
              aria-description={setor.aviso ?? textoDoSelo}
              aria-haspopup={setor.isTema ? 'dialog' : undefined}
              aria-expanded={setor.isTema ? isTemaAberto : undefined}
              onClick={() => handleEscolher(setor)}
              className={cn(
                'flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-caneta',
                setor.isAtiva && 'bg-accent font-semibold text-violeta-profundo',
              )}
            >
              <Icone aria-hidden className="size-4" />
              {setor.nome}
              {selo && <span className="ml-auto text-xs text-muted-foreground">{selo}</span>}
              {setor.aviso && (
                <span aria-hidden className="ml-auto size-2 rounded-full bg-alerta" />
              )}
            </button>
            {setor.isTema && isTemaAberto && <SeletorTemaDaRoda className="mt-1 w-full" />}
          </div>
        )
      })}
    </div>,
    document.body,
  )
}
