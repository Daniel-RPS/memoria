import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { limparMidia, simularMidia } from '@/test/midia'
import { renderizarApp } from '@/test/renderizar-app'

describe('menu de celular da barra lateral', () => {
  afterEach(limparMidia)

  it('em tela estreita, Calendário abre um único menu (o de celular) e Semana abre a semana', async () => {
    simularMidia('(max-width: 639.98px)', true)
    const usuario = userEvent.setup()
    const router = renderizarApp('/inicio')

    const navegacao = screen.getByRole('navigation', { name: 'Telas' })
    await usuario.click(within(navegacao).getByRole('button', { name: 'Calendário' }))

    const menus = await screen.findAllByRole('menu', { name: 'Calendário' })
    expect(menus).toHaveLength(1)
    const [menu] = menus
    expect(menu).toHaveAttribute('data-menu-mobile-da-barra')

    await usuario.click(within(menu).getByRole('menuitem', { name: 'Semana' }))
    expect(router.state.location.pathname).toMatch(/^\/semana\/\d{4}-\d{2}-\d{2}$/)
  })
})
