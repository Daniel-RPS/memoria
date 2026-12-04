import { useEffect } from 'react'
import { gravarPreferencia, lerPreferencia } from '@/app/preferencia-local'
import { limparVoltasAntigas } from '@/db/repositories/group-repository'

export const CHAVE_LIMPEZA_DE_VOLTAS = 'memoria:limpeza-voltas-v1'

/**
 * Roda uma vez neste navegador a limpeza dos marcadores de voltas antigas
 * (`limparVoltasAntigas`, idempotente: outra aba rodando junto não estraga nada).
 */
export function useLimpezaDeVoltas() {
  useEffect(() => {
    if (lerPreferencia(CHAVE_LIMPEZA_DE_VOLTAS) !== null) return
    limparVoltasAntigas()
      .then(({ marcadoresApagados, cardsApagados }) => {
        const isVazia = marcadoresApagados === 0 && cardsApagados === 0
        // Outra execução simultânea (outra aba, ou o efeito duplo do modo dev) pode ter limpado
        // antes: não troca a contagem dela por "0/0".
        if (isVazia && lerPreferencia(CHAVE_LIMPEZA_DE_VOLTAS) !== null) return
        gravarPreferencia(CHAVE_LIMPEZA_DE_VOLTAS, `${marcadoresApagados}/${cardsApagados}`)
        if (!isVazia) {
          console.info(
            `MemorIA: limpeza de voltas apagou ${marcadoresApagados} marcador(es) e ${cardsApagados} card(s).`,
          )
        }
      })
      .catch(() => {
        // Sem a limpeza o app segue igual; tenta de novo na próxima abertura.
      })
  }, [])
}
