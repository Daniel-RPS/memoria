import { useState } from 'react'
import { Lock, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { CabecalhoPagina } from '@/components/cabecalho-pagina'
import { Button } from '@/components/ui/button'
import {
  bloquearCofre,
  criarEntradaNoCofre,
  excluirEntradaDoCofre,
} from '@/db/repositories/cofre-repository'
import { CampoBuscaCofre } from '@/features/cofre/components/campo-busca-cofre'
import { CartaoNovaSenha } from '@/features/cofre/components/cartao-nova-senha'
import { CartaoSenhaCofre } from '@/features/cofre/components/cartao-senha-cofre'
import { CartaoSenhaIlegivel } from '@/features/cofre/components/cartao-senha-ilegivel'
import { TelaBloqueioCofre } from '@/features/cofre/components/tela-bloqueio-cofre'
import { useCofre } from '@/features/cofre/hooks/use-cofre'
import { filtrarEntradasDoCofre } from '@/lib/busca-no-cofre'

/** Página do Cofre de senhas, com armazenamento local criptografado no navegador. */
export function CofrePage() {
  const {
    isCarregandoConfiguracao,
    hasCofreConfigurado,
    isDesbloqueado,
    chaveMestra,
    entradas,
    isCarregandoEntradas,
  } = useCofre()

  const [isAdicionando, setIsAdicionando] = useState(false)
  const [busca, setBusca] = useState('')
  const entradasVisiveis = filtrarEntradasDoCofre(entradas, busca)

  async function handleBloquear() {
    setIsAdicionando(false)
    setBusca('')
    try {
      await bloquearCofre()
    } catch {
      toast.error('Não foi possível bloquear o cofre. Tente de novo.')
    }
  }

  async function handleSalvarSenha(dados: { origem: string; email: string; senha: string }) {
    if (!chaveMestra) return
    await criarEntradaNoCofre(chaveMestra, dados)
    setIsAdicionando(false)
    toast('Senha salva no cofre')
  }

  async function handleExcluir(id: string) {
    await excluirEntradaDoCofre(id)
  }

  return (
    <>
      <CabecalhoPagina
        titulo="Cofre"
        descricao="Local onde você pode guardar suas senhas, esses dados ficam apenas em seu navegador"
        acao={
          isDesbloqueado ? (
            <Button type="button" variant="outline" size="sm" onClick={() => void handleBloquear()}>
              <Lock aria-hidden /> Bloquear
            </Button>
          ) : undefined
        }
      />

      {isCarregandoConfiguracao ? (
        <p className="mt-8 text-sm text-grafite">Carregando cofre…</p>
      ) : !isDesbloqueado || !chaveMestra ? (
        <TelaBloqueioCofre hasCofreConfigurado={hasCofreConfigurado} />
      ) : (
        <div className="mt-6">
          <div className="flex items-center justify-between gap-3">
            {entradas.length > 0 ? (
              <CampoBuscaCofre busca={busca} onAlterar={setBusca} />
            ) : (
              <span />
            )}
            <button
              type="button"
              aria-label="Adicionar senha"
              aria-expanded={isAdicionando}
              disabled={isAdicionando}
              onClick={() => setIsAdicionando(true)}
              className="flex size-10 items-center justify-center rounded-full bg-caneta text-primary-foreground shadow-sm transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-caneta disabled:pointer-events-none disabled:opacity-45 motion-reduce:transition-none"
            >
              <Plus aria-hidden className="size-5" strokeWidth={2.2} />
            </button>
          </div>

          {isAdicionando && (
            <CartaoNovaSenha
              onSalvar={handleSalvarSenha}
              onCancelar={() => setIsAdicionando(false)}
            />
          )}

          <div className="mt-4 flex flex-col gap-3">
            {!isCarregandoEntradas && entradas.length === 0 && !isAdicionando ? (
              <div className="rounded-lg border border-dashed border-pauta bg-papel/60 p-6 text-center text-sm text-grafite">
                Nenhuma senha guardada ainda. Clique no botão + para adicionar a primeira.
              </div>
            ) : entradasVisiveis.length === 0 && entradas.length > 0 ? (
              <p className="rounded-lg border border-dashed border-pauta bg-papel/60 p-6 text-center text-sm text-grafite">
                Nenhuma senha com esse título.
              </p>
            ) : (
              entradasVisiveis.map((entrada) =>
                entrada.isIlegivel ? (
                  <CartaoSenhaIlegivel key={entrada.id} id={entrada.id} onExcluir={handleExcluir} />
                ) : (
                  <CartaoSenhaCofre
                    key={entrada.id}
                    entrada={entrada}
                    chaveMestra={chaveMestra}
                    onExcluir={handleExcluir}
                  />
                ),
              )
            )}
          </div>
        </div>
      )}
    </>
  )
}
