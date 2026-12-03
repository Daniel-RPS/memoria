import { expect, test, type Locator, type Page } from '@playwright/test'

/** Tempo nas subetapas: várias juntas, uma vez só na tarefa e em Dados, e soma entre dias. */

const HOJE = '2026-11-04'
const AMANHA = '2026-11-05'
const TAREFA = 'Tarefa X'
const SUBETAPA = 'Subetapa 2'

async function semear(page: Page) {
  await page.evaluate(
    async ({ hoje, titulo }) => {
      const importar = (caminho: string) => import(/* @vite-ignore */ caminho)
      const tarefas = await importar('/src/db/repositories/task-repository.ts')
      const subetapas = await importar('/src/db/repositories/subtask-repository.ts')
      const tarefa = await tarefas.criarTarefa({ titulo, data: hoje })
      await subetapas.criarSubtarefas(tarefa.id, ['Subetapa 1', 'Subetapa 2', 'Subetapa 3'])
    },
    { hoje: HOJE, titulo: TAREFA },
  )
}

async function escolherNoMenu(page: Page, linha: Locator, titulo: string, opcao: string) {
  await linha.getByRole('button', { name: `Mais ações para ${titulo}` }).click()
  await page.getByRole('menuitem', { name: opcao, exact: true }).click()
}

/** Abre o dia com as subetapas da tarefa à mostra. */
async function abrirDia(page: Page, data: string) {
  await page.goto(`/dia/${data}`)
  await page.getByRole('button', { name: new RegExp(`^Subetapas de ${TAREFA}`) }).click()
  return page.locator('[data-alvo-subetapa]').filter({ hasText: SUBETAPA })
}

async function conferirTempoGasto(page: Page, titulo: string, texto: string) {
  await page.getByRole('button', { name: `Mais ações para ${titulo}` }).click()
  await expect(page.locator('[data-tempo-gasto]')).toHaveText(`Tempo gasto: ${texto}`)
  await page.keyboard.press('Escape')
}

test('tempo da subetapa entra na tarefa e em Dados, e soma depois de adiar', async ({ page }) => {
  test.setTimeout(90_000)
  await page.clock.install({ time: new Date(`${HOJE}T09:00:00-03:00`) })
  await page.goto(`/dia/${HOJE}`)
  await semear(page)

  let subetapa = await abrirDia(page, HOJE)
  await escolherNoMenu(page, subetapa, SUBETAPA, 'Marcar como em andamento')
  await expect(subetapa.getByText('agora · <1 min')).toBeVisible()
  await page.clock.fastForward((3 * 60 + 3) * 60_000)
  await expect(subetapa.getByText('agora · 3h 03')).toBeVisible()

  await escolherNoMenu(page, subetapa, SUBETAPA, 'Parar andamento')
  await expect(subetapa.locator('[data-tempo-subetapa]')).toHaveText('3h 03')
  await conferirTempoGasto(page, TAREFA, '3h 03')

  await page.goto('/dados/tempo')
  await page.getByRole('button', { name: 'Hoje', exact: true }).click()
  await expect(page.getByText('trabalhadas').locator('..')).toContainText('3h 03')
  await expect(page.getByText('6h 06')).toHaveCount(0)
  await page.locator('[data-categoria-tempo="Sem categoria"]').getByRole('button').first().click()
  await expect(
    page.locator(`[data-linha-tempo="${TAREFA}"]`).getByText(`${SUBETAPA} · 3h 03`),
  ).toBeVisible()

  await page.goto(`/dia/${HOJE}`)
  const linha = page
    .getByRole('list', { name: 'Pendentes' })
    .getByRole('listitem')
    .filter({ hasText: TAREFA })
    .first()
  await escolherNoMenu(page, linha, TAREFA, 'Adiar para amanhã')
  await expect(page.getByRole('button', { name: `Mais ações para ${TAREFA}` })).toHaveCount(0)

  await page.clock.setSystemTime(new Date(`${AMANHA}T09:00:00-03:00`))
  subetapa = await abrirDia(page, AMANHA)
  await escolherNoMenu(page, subetapa, SUBETAPA, 'Marcar como em andamento')
  await expect(subetapa.getByText('agora · <1 min')).toBeVisible()
  await page.clock.fastForward(10 * 60_000)
  await expect(subetapa.getByText('agora · 10 min')).toBeVisible()
  await escolherNoMenu(page, subetapa, SUBETAPA, 'Parar andamento')
  await expect(subetapa.locator('[data-tempo-subetapa]')).toHaveText('3h 13')
  await conferirTempoGasto(page, SUBETAPA, '3h 13')
  await conferirTempoGasto(page, TAREFA, '3h 13')
})

test('três subetapas juntas: cada uma conta o seu tempo e a tarefa conta uma vez', async ({
  page,
}) => {
  test.setTimeout(90_000)
  await page.clock.install({ time: new Date(`${HOJE}T09:00:00-03:00`) })
  await page.goto(`/dia/${HOJE}`)
  await semear(page)
  await abrirDia(page, HOJE)

  const nomes = ['Subetapa 1', 'Subetapa 2', 'Subetapa 3']
  const [um, dois, tres] = nomes.map((nome) =>
    page.locator('[data-alvo-subetapa]').filter({ hasText: nome }),
  )
  for (const [indice, linha] of [um, dois, tres].entries()) {
    await escolherNoMenu(page, linha, nomes[indice], 'Marcar como em andamento')
    await expect(linha.locator('[data-indicador-andamento]')).toBeVisible()
  }
  // O indicador da tarefa vem antes dos das subetapas.
  const daTarefa = page.locator('[data-indicador-andamento]').first()

  await page.clock.fastForward(20 * 60_000)
  for (const linha of [um, dois, tres]) await expect(linha).toContainText('agora · 20 min')
  await expect(daTarefa).toHaveText('agora · 20 min')

  await escolherNoMenu(page, dois, nomes[1], 'Parar andamento')
  await page.clock.fastForward(10 * 60_000)
  await expect(um).toContainText('agora · 30 min')
  await expect(tres).toContainText('agora · 30 min')
  await expect(dois.locator('[data-tempo-subetapa]')).toHaveText('20 min')
  await expect(daTarefa).toHaveText('agora · 30 min')

  await page.getByRole('button', { name: `Mais ações para ${TAREFA}` }).click()
  await page.getByRole('menuitem', { name: 'Parar andamento', exact: true }).click()
  await expect(page.locator('[data-indicador-andamento]')).toHaveCount(0)

  await page.goto('/dados/tempo')
  await page.getByRole('button', { name: 'Hoje', exact: true }).click()
  await page.locator('[data-categoria-tempo="Sem categoria"]').getByRole('button').first().click()
  const linhaTempo = page.locator(`[data-linha-tempo="${TAREFA}"]`)
  await expect(linhaTempo.getByText('30 min', { exact: true }).first()).toBeVisible()
  await expect(linhaTempo.getByText('Subetapas ao mesmo tempo em parte do período')).toBeVisible()
})
