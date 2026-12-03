import { useLiveQuery } from 'dexie-react-hooks'
import { listarSubtarefas } from '@/db/repositories/subtask-repository'
import { agruparSubtarefas } from '@/lib/tarefas'

export function useSubetapasDaTarefa(id: string) {
  const subtarefas = useLiveQuery(() => listarSubtarefas([id]), [id])
  return agruparSubtarefas(subtarefas ?? [])
}
