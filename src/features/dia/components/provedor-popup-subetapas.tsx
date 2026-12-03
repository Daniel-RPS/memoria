import { useCallback, useState, type ReactNode } from 'react'
import type { DataLocal, Task } from '@/db/types'
import { acharDonoDoPopup, type AlvoDoPopup } from '@/domain/popup-subetapas'
import {
  ContextoPopupSubetapas,
  type OpcoesDoPopup,
} from '@/features/dia/hooks/contexto-popup-subetapas'
import { useSelecaoDaFolha } from '@/features/dia/hooks/use-selecao'
import { PopupSubetapas } from '@/features/dia/components/popup-subetapas'
import type { EntradaDoDia } from '@/lib/grupos'

interface ProvedorPopupSubetapasProps {
  entradas: EntradaDoDia[]
  concluidas: Task[]
  hoje: DataLocal
  /** Só no modo Cartões. */
  isAtivo: boolean
  children: ReactNode
}

/**
 * Guarda qual tarefa está no popup de subetapas. Fica FORA dos cartões: concluir a tarefa troca o
 * cartão de lista e o popup continua aberto; e nada nele alcança o arrastar dos cartões.
 */
export function ProvedorPopupSubetapas({
  entradas,
  concluidas,
  hoje,
  isAtivo,
  children,
}: ProvedorPopupSubetapasProps) {
  const [alvo, setAlvo] = useState<AlvoDoPopup | null>(null)
  const [isAberto, setIsAberto] = useState(false)
  const [isFocandoNova, setIsFocandoNova] = useState(false)
  const selecao = useSelecaoDaFolha()
  const dono = alvo && isAtivo ? acharDonoDoPopup(alvo, entradas, concluidas) : null

  // Movida, arquivada ou excluída: fecha (e não reabre se a ação for desfeita).
  if (isAberto && !dono) setIsAberto(false)

  const abrir = useCallback((novo: AlvoDoPopup, opcoes?: OpcoesDoPopup) => {
    setAlvo(novo)
    setIsFocandoNova(opcoes?.isFocandoNova === true)
    setIsAberto(true)
  }, [])

  function handleFechar() {
    setIsAberto(false)
    // Subetapas selecionadas no popup deixam de estar à vista.
    if (selecao.tipo === 'subetapas') selecao.encerrar()
  }

  return (
    <ContextoPopupSubetapas.Provider value={abrir}>
      {children}
      {dono && (
        <PopupSubetapas
          dono={dono}
          hoje={hoje}
          isAberto={isAberto}
          isFocandoNova={isFocandoNova}
          onFechar={handleFechar}
        />
      )}
    </ContextoPopupSubetapas.Provider>
  )
}
