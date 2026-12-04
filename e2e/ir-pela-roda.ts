import type { Page } from '@playwright/test'

/**
 * Abre uma tela pela roda da barra lateral (ex.: "Calendário" › "Semana"). Os botões da roda têm
 * `pointer-events-none` (o mouse usa o setor do SVG), então o destino é escolhido pelo teclado.
 */
export async function irPelaRoda(page: Page, grupo: string, tela: string) {
  await page.getByRole('navigation', { name: 'Telas' }).getByRole('button', { name: grupo }).click()
  await page
    .getByRole('menu', { name: grupo })
    .getByRole('menuitem', { name: tela, exact: true })
    .focus()
  await page.keyboard.press('Enter')
}

/** Abre Notas (roda "Organização") e espera o endereço mudar. */
export async function irParaNotas(page: Page) {
  await irPelaRoda(page, 'Organização', 'Notas')
  await page.waitForURL(/\/notas/)
}
