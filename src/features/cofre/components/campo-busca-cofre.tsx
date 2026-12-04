import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'

interface CampoBuscaCofreProps {
  busca: string
  onAlterar: (busca: string) => void
}

/** Campo de pesquisa do Cofre: procura só pelo título das senhas. */
export function CampoBuscaCofre({ busca, onAlterar }: CampoBuscaCofreProps) {
  return (
    <label className="relative w-72 max-w-full">
      <Search
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-grafite"
      />
      <span className="sr-only">Pesquisar pelo título</span>
      <Input
        type="search"
        name="busca-cofre"
        autoComplete="off"
        placeholder="Pesquisar pelo título"
        value={busca}
        onChange={(evento) => onAlterar(evento.target.value)}
        className="pl-8"
      />
    </label>
  )
}
