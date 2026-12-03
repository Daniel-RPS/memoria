import { useRef, type KeyboardEvent } from 'react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import type { DataLocal } from '@/db/types'
import type { DonoDoPopup } from '@/domain/popup-subetapas'
import { CabecalhoPopupSubetapas } from '@/features/dia/components/cabecalho-popup-subetapas'
import { ListaSubtarefas } from '@/features/dia/components/lista-subtarefas'
import { useSubetapasDe } from '@/hooks/contexto-subetapas'
import { isCampoDeTexto } from '@/lib/teclado'

interface PopupSubetapasProps {
  dono: DonoDoPopup
  hoje: DataLocal
  isAberto: boolean
  /** Abre no campo "Adicionar subetapa" em vez de no botão de fechar. */
  isFocandoNova: boolean
  onFechar: () => void
}

/** Arrasto de subetapa em curso: o Esc é dele. */
const SUBETAPA_SENDO_ARRASTADA = '[data-popup-subetapas] [data-alca-arrasto][aria-pressed="true"]'

/** Modo Cartões: a tarefa e todas as subetapas dela num popup largo, com rolagem só na lista. */
export function PopupSubetapas({
  dono,
  hoje,
  isAberto,
  isFocandoNova,
  onFechar,
}: PopupSubetapasProps) {
  const { registro } = dono
  const subetapas = useSubetapasDe(registro.id)
  const botaoFecharRef = useRef<HTMLButtonElement>(null)

  function handleMudarAberto(isAbrir: boolean) {
    if (isAbrir) return
    // Clique fora com um título em edição: sair do campo salva, como em qualquer lugar.
    const foco = document.activeElement
    if (foco instanceof HTMLElement && isCampoDeTexto(foco)) foco.blur()
    onFechar()
  }

  function handleKeyDown(evento: KeyboardEvent<HTMLDivElement>) {
    if (evento.key !== 'Escape' || !(evento.target instanceof HTMLInputElement)) return
    // O campo "Adicionar subetapa" continua na tela depois do Esc: sai dele aqui.
    if (evento.target.form && isCampoDeTexto(evento.target)) botaoFecharRef.current?.focus()
  }

  return (
    <Dialog open={isAberto} onOpenChange={handleMudarAberto}>
      <DialogContent
        data-popup-subetapas=""
        data-no-drag=""
        data-sem-arrasto=""
        aria-modal="true"
        aria-describedby={undefined}
        showCloseButton={false}
        onKeyDown={handleKeyDown}
        onOpenAutoFocus={(evento) => {
          evento.preventDefault()
          botaoFecharRef.current?.focus()
        }}
        onCloseAutoFocus={(evento) => {
          evento.preventDefault()
          document
            .querySelector<HTMLElement>(`[data-abre-subetapas="${CSS.escape(registro.id)}"]`)
            ?.focus()
        }}
        onEscapeKeyDown={(evento) => {
          // Em edição (ou arrastando uma subetapa), o Esc só sai disso.
          if (
            isCampoDeTexto(evento.target) ||
            document.querySelector(SUBETAPA_SENDO_ARRASTADA) !== null
          ) {
            evento.preventDefault()
          }
        }}
        onInteractOutside={(evento) => {
          const alvo = evento.detail.originalEvent.target
          if (alvo instanceof Element && alvo.closest('[data-sonner-toaster]')) {
            evento.preventDefault()
          }
        }}
        className="flex max-h-[80vh] flex-col gap-0 overflow-hidden bg-papel p-0 text-tinta max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none sm:max-w-[40rem]"
      >
        <CabecalhoPopupSubetapas
          dono={dono}
          subetapas={subetapas}
          hoje={hoje}
          botaoFecharRef={botaoFecharRef}
        />
        <ListaSubtarefas
          dono={registro}
          subtarefas={subetapas}
          isFocandoNovaSubtarefa={isFocandoNova}
          isCampoNoTopo
        />
      </DialogContent>
    </Dialog>
  )
}
