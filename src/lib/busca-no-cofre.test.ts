import { describe, expect, it } from 'vitest'
import { filtrarEntradasDoCofre } from '@/lib/busca-no-cofre'

const entradas = [
  { id: '1', origem: 'Github Poose', email: 'hostinger@exemplo.com', isIlegivel: false },
  { id: '2', origem: 'Hostinger', email: 'pessoa@exemplo.com', isIlegivel: false },
  { id: '3', origem: 'Configurações do Roteador', email: '', isIlegivel: false },
  { id: '4', origem: '', email: '', isIlegivel: true },
]

const ids = (busca: string) => filtrarEntradasDoCofre(entradas, busca).map(({ id }) => id)

describe('filtrarEntradasDoCofre', () => {
  it('sem termo devolve tudo, inclusive as ilegíveis', () => {
    expect(ids('')).toEqual(['1', '2', '3', '4'])
    expect(ids('   ')).toEqual(['1', '2', '3', '4'])
  })

  it('busca só no título, sem diferenciar maiúsculas nem acentos', () => {
    expect(ids('github')).toEqual(['1'])
    expect(ids('HOST')).toEqual(['2'])
    expect(ids('configuracoes')).toEqual(['3'])
  })

  it('nunca busca pelo email', () => {
    expect(ids('exemplo.com')).toEqual([])
    expect(ids('pessoa')).toEqual([])
  })
})
