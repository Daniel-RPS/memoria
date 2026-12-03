import { BotaoExcluirSenha } from '@/features/cofre/components/botao-excluir-senha'

interface CartaoSenhaIlegivelProps {
  id: string
  onExcluir: (id: string) => Promise<void>
}

/** Registro gravado com outra chave: não dá para ler, mas dá para excluir sem travar o cofre. */
export function CartaoSenhaIlegivel({ id, onExcluir }: CartaoSenhaIlegivelProps) {
  return (
    <article className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-pauta bg-papel px-4 py-3">
      <div className="min-w-0">
        <p className="text-[0.9375rem] font-medium text-tinta">Registro ilegível</p>
        <p className="text-sm text-grafite">
          Foi gravado com a senha mestra de outro cofre e não pode ser aberto.
        </p>
      </div>
      <BotaoExcluirSenha rotulo="Excluir registro ilegível" onExcluir={() => onExcluir(id)} />
    </article>
  )
}
