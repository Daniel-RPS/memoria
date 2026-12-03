import {
  definirAndamento,
  definirAndamentoDaSubetapa,
  quantidadeAlterada,
  restaurarAndamento,
  type AlvosDeAndamento,
  type AndamentoAnterior,
} from '@/db/repositories/andamento-repository'
import { avisarComDesfazer } from '@/hooks/use-mover-tarefas'
import { textoDoAndamento } from '@/lib/andamento'

/**
 * Marcar e parar o "em andamento" com aviso e "Desfazer" (o Ctrl+Z também aciona). A regra de
 * quem pode ser marcado e de quando a marca sai sozinha está em `lib/andamento`.
 */
export function useAndamento() {
  function avisar(anteriores: AndamentoAnterior, isMarcar: boolean) {
    const quantidade = quantidadeAlterada(anteriores)
    if (quantidade > 0) {
      avisarComDesfazer(textoDoAndamento(quantidade, isMarcar), () =>
        restaurarAndamento(anteriores),
      )
    }
    return quantidade
  }

  async function aplicar(alvos: AlvosDeAndamento, isMarcar: boolean) {
    return avisar(await definirAndamento(alvos, isMarcar), isMarcar)
  }

  return {
    marcarEmAndamento: (alvos: AlvosDeAndamento) => aplicar(alvos, true),
    pararAndamento: (alvos: AlvosDeAndamento) => aplicar(alvos, false),
    definirSubetapaEmAndamento: async (subetapaId: string, isMarcar: boolean) =>
      avisar(await definirAndamentoDaSubetapa(subetapaId, isMarcar), isMarcar),
  }
}
