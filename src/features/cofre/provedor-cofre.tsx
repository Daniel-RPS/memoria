import { useCallback, useState, type ReactNode } from 'react'
import { ContextoCofre } from '@/features/cofre/hooks/use-cofre'

/**
 * Mantém a CryptoKey derivada da senha mestra exclusivamente em memória durante a sessão.
 * Recarregar a página ou fechar o navegador limpa o estado automaticamente.
 */
export function ProvedorCofre({ children }: { children: ReactNode }) {
  const [chaveMestra, setChaveMestra] = useState<CryptoKey | null>(null)

  const desbloquear = useCallback((chave: CryptoKey) => {
    setChaveMestra(chave)
  }, [])

  const bloquear = useCallback(() => {
    setChaveMestra(null)
  }, [])

  return (
    <ContextoCofre.Provider
      value={{
        chaveMestra,
        isDesbloqueado: chaveMestra !== null,
        desbloquear,
        bloquear,
      }}
    >
      {children}
    </ContextoCofre.Provider>
  )
}
