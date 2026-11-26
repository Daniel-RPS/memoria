import { useSyncExternalStore } from 'react'

/** Mesmo corte do `sm` do Tailwind (640px): abaixo disso a tela é estreita. */
const CONSULTA_TELA_ESTREITA = '(max-width: 639.98px)'

function obterConsulta(): MediaQueryList | undefined {
  if (typeof window === 'undefined') return undefined
  return window.matchMedia?.(CONSULTA_TELA_ESTREITA)
}

function assinar(avisar: () => void) {
  const consulta = obterConsulta()
  consulta?.addEventListener('change', avisar)
  return () => consulta?.removeEventListener('change', avisar)
}

function lerTelaEstreita() {
  return obterConsulta()?.matches ?? false
}

function lerNoServidor() {
  return false
}

/** `true` quando a janela está abaixo do `sm` do Tailwind (celular); `false` sem `matchMedia`. */
export function useTelaEstreita() {
  return useSyncExternalStore(assinar, lerTelaEstreita, lerNoServidor)
}
