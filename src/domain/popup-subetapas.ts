import type { GroupItem, Task } from '@/db/types'
import type { EntradaDoDia, GrupoDoDia } from '@/lib/grupos'

/** Quem abriu o popup, como estava ao abrir (o lugar dele serve para notar que foi movido). */
export type AlvoDoPopup = { tipo: 'tarefa'; registro: Task } | { tipo: 'item'; registro: GroupItem }

/** O dono das subetapas como está agora no banco. */
export type DonoDoPopup =
  { tipo: 'tarefa'; registro: Task } | { tipo: 'item'; registro: GroupItem; grupo: GrupoDoDia }

function isMesmoLugar(antes: GroupItem, agora: GroupItem) {
  return (
    antes.cardId === agora.cardId &&
    (antes.status === 'transferido') === (agora.status === 'transferido')
  )
}

/**
 * O dono atual no dia mostrado, ou `null` se ele saiu de onde estava (movido, arquivado,
 * excluído, colocado em grupo ou tirado dele): aí o popup fecha.
 */
export function acharDonoDoPopup(
  alvo: AlvoDoPopup,
  entradas: EntradaDoDia[],
  concluidas: Task[],
): DonoDoPopup | null {
  if (alvo.tipo === 'tarefa') {
    const pendentes = entradas.flatMap((entrada) =>
      entrada.tipo === 'tarefa' ? [entrada.tarefa] : [],
    )
    const registro = [...pendentes, ...concluidas].find(({ id }) => id === alvo.registro.id)
    return registro ? { tipo: 'tarefa', registro } : null
  }
  for (const entrada of entradas) {
    if (entrada.tipo !== 'grupo') continue
    const registro = entrada.grupo.itens.find(({ id }) => id === alvo.registro.id)
    if (registro && isMesmoLugar(alvo.registro, registro)) {
      return { tipo: 'item', registro, grupo: entrada.grupo }
    }
  }
  return null
}
