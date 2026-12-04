import { useMemo, useSyncExternalStore } from 'react'
import { z } from 'zod'
import { gravarPreferencia, lerPreferencia } from '@/app/preferencia-local'
import type { EstadosDosCards } from '@/domain/grupos-transferidos'

/** Escolhas do usuário (abrir/recolher) por card da Semana, `${serieId}:${data}` → aberto. */
export const CHAVE_CARDS_DA_SEMANA = 'memoria:semana:cards-abertos'
const EVENTO = 'memoria:cards-da-semana'
const esquemaEstados = z.record(z.string(), z.boolean())

/** Sem localStorage (janela privada), o estado vale só até recarregar. */
let textoEmMemoria: string | null = null

function assinar(avisar: () => void) {
  const handleArmazenamento = (evento: StorageEvent) => {
    if (evento.key === null || evento.key === CHAVE_CARDS_DA_SEMANA) avisar()
  }
  window.addEventListener(EVENTO, avisar)
  window.addEventListener('storage', handleArmazenamento)
  return () => {
    window.removeEventListener(EVENTO, avisar)
    window.removeEventListener('storage', handleArmazenamento)
  }
}

function lerTexto() {
  return lerPreferencia(CHAVE_CARDS_DA_SEMANA) ?? textoEmMemoria
}

function lerEstados(texto: string | null): EstadosDosCards {
  if (!texto) return {}
  try {
    const resultado = esquemaEstados.safeParse(JSON.parse(texto))
    return resultado.success ? resultado.data : {}
  } catch {
    return {}
  }
}

/** Lê o que está guardado AGORA, aplica a mudança e grava (telas e abas não se atropelam). */
export function atualizarCardsDaSemana(mudar: (atual: EstadosDosCards) => EstadosDosCards) {
  const atual = lerEstados(lerTexto())
  const novo = mudar(atual)
  if (novo === atual) return
  const texto = JSON.stringify(novo)
  gravarPreferencia(CHAVE_CARDS_DA_SEMANA, texto)
  textoEmMemoria = lerPreferencia(CHAVE_CARDS_DA_SEMANA) === texto ? null : texto
  window.dispatchEvent(new Event(EVENTO))
}

/** Estados salvos dos cards da Semana (reage a gravações desta e de outras abas). */
export function useCardsDaSemana(): EstadosDosCards {
  const texto = useSyncExternalStore(assinar, lerTexto)
  return useMemo(() => lerEstados(texto), [texto])
}
