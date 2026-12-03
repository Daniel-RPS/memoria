import { expect, test, type Page } from '@playwright/test'

/** Modo Cartões: o contador de subetapas abre um popup; na Lista continua expandindo na linha. */

const HOJE = '2026-11-03'
const TAREFA = 'Mudar de casa'
const TOTAL = 18
const FEITAS = 14

async function semear(page: Page) {
  await page.evaluate(
    async ({ hoje, titulo, total, feitas }) => {
      const importar = (caminho: string) => import(/* @vite-ignore */ caminho)
      const tarefas = await importar('/src/db/repositories/task-repository.ts')
      const subetapas = await importar('/src/db/repositories/subtask-repository.ts')
      const tarefa = await tarefas.criarTarefa({ titulo, data: hoje })
      // Todas antes de marcar: marcar a única pendente concluiria a tarefa.
      const ids: string[] = []
      for (let numero = 1; numero <= total; numero += 1) {
        const nova = await subetapas.criarSubtarefa({
          taskId: tarefa.id,
          titulo: `Etapa ${numero}`,
        })
        ids.push(nova.id)
      }
      for (const id of ids.slice(0, feitas)) await subetapas.definirConclusaoSubtarefa(id, true)
    },
    { hoje: HOJE, titulo: TAREFA, total: TOTAL, feitas: FEITAS },
  )
}

async function escolherModo(page: Page, modo: string) {
  await page
    .getByRole('group', { name: 'Visualização do dia' })
    .getByRole('button', { name: modo })
    .click()
}

// Com o popup aberto o resto da página fica fora da árvore acessível: por isso os seletores CSS.
const cartaoDe = (page: Page) => page.locator('.group\\/linha').filter({ hasText: TAREFA })
const chevronDe = (page: Page) => page.locator('[data-abre-subetapas]')
const popupDe = (page: Page) => page.getByRole('dialog', { name: TAREFA })

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${HOJE}T10:00:00-03:00`))
  await page.goto('/dia/2026-11-04')
  await semear(page)
  await page.goto(`/dia/${HOJE}`)
  await escolherModo(page, 'Cartões')
  await expect(chevronDe(page)).toHaveText('14/18')
})

test('chevron abre o popup com as 18 subetapas sem mudar a altura do cartão; o corpo não abre', async ({
  page,
}) => {
  const alturaAntes = (await cartaoDe(page).boundingBox())?.height
  const caixa = await cartaoDe(page).boundingBox()
  // Rodapé do cartão, longe do contador.
  await page.mouse.click(
    (caixa?.x ?? 0) + (caixa?.width ?? 0) - 12,
    (caixa?.y ?? 0) + (caixa?.height ?? 0) - 8,
  )
  await expect(page.getByRole('dialog')).toHaveCount(0)

  const chevron = page.getByRole('button', { name: 'Ver subetapas (14/18)', exact: true })
  await expect(chevron).toHaveAttribute('aria-haspopup', 'dialog')
  await chevron.click()
  const popup = popupDe(page)
  await expect(popup).toHaveAttribute('aria-modal', 'true')
  await expect(popup.getByRole('button', { name: 'Fechar' })).toBeFocused()
  await expect(popup.getByRole('heading', { name: TAREFA })).toBeVisible()
  await expect(popup.locator('[data-alvo-subetapa]')).toHaveCount(TOTAL)
  expect((await cartaoDe(page).boundingBox())?.height).toBe(alturaAntes)

  // Só a lista rola: o popup cabe em 80% da tela e o campo de adicionar fica à vista.
  const altura = (await popup.boundingBox())?.height ?? 0
  expect(altura).toBeLessThanOrEqual(1000 * 0.8 + 1)
  await popup.getByText('Etapa 18', { exact: true }).scrollIntoViewIfNeeded()
  await expect(popup.getByPlaceholder('Adicionar subetapa')).toBeInViewport()
})

test('marcar e adicionar no popup atualizam o popup e o cartão na hora; concluir não o fecha', async ({
  page,
}) => {
  await chevronDe(page).click()
  const popup = popupDe(page)
  const contador = popup.locator('[data-contador-popup]')
  await popup.getByRole('checkbox', { name: 'Concluir Etapa 15' }).click()
  await expect(contador).toHaveText('15/18')
  await expect(chevronDe(page)).toHaveText('15/18')

  const campo = popup.getByPlaceholder('Adicionar subetapa')
  await campo.fill('Etapa nova')
  await campo.press('Enter')
  await expect(popup.locator('[data-alvo-subetapa]').last()).toContainText('Etapa nova')
  await expect(contador).toHaveText('15/19')
  await expect(chevronDe(page)).toHaveText('15/19')

  // Concluir a tarefa leva o cartão para "Concluídas" e o popup continua aberto.
  await popup.getByRole('checkbox', { name: `Concluir ${TAREFA}` }).click()
  await expect(popup.getByRole('checkbox', { name: `Desmarcar ${TAREFA}` })).toBeChecked()

  // O aviso e o Desfazer seguem ao alcance: aqui, o da prioridade.
  await popup.getByRole('checkbox', { name: `Desmarcar ${TAREFA}` }).click()
  await popup.getByRole('button', { name: 'Marcar como prioridade' }).click()
  await expect(popup.getByRole('button', { name: 'Tirar prioridade' })).toBeVisible()
  await page.locator('[data-sonner-toast] button', { hasText: 'Desfazer' }).first().click()
  await expect(popup.getByRole('button', { name: 'Marcar como prioridade' })).toBeVisible()
})

test('Esc em edição só sai da edição; Esc e clique fora fecham e o foco volta ao chevron', async ({
  page,
}) => {
  await chevronDe(page).click()
  const popup = popupDe(page)

  await popup.getByPlaceholder('Adicionar subetapa').fill('rascunho')
  await page.keyboard.press('Escape')
  await expect(popup).toBeVisible()
  await expect(popup.getByPlaceholder('Adicionar subetapa')).not.toBeFocused()

  await popup.getByRole('button', { name: 'Etapa 2', exact: true }).click()
  await expect(popup.getByRole('textbox', { name: 'Nome da tarefa' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(popup.getByRole('textbox', { name: 'Nome da tarefa' })).toHaveCount(0)
  await expect(popup).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(popup).toHaveCount(0)
  await expect(chevronDe(page)).toBeFocused()

  await chevronDe(page).click()
  await expect(popup).toBeVisible()
  await page.mouse.click(20, 500)
  await expect(popup).toHaveCount(0)
  await expect(chevronDe(page)).toBeFocused()
})

test('excluída com o popup aberto: ele fecha', async ({ page }) => {
  await chevronDe(page).click()
  await expect(popupDe(page)).toBeVisible()
  await page.evaluate(async () => {
    const importar = (caminho: string) => import(/* @vite-ignore */ caminho)
    const { db } = await importar('/src/db/database.ts')
    const tarefas = await importar('/src/db/repositories/task-repository.ts')
    const [tarefa] = await db.tasks.toArray()
    await tarefas.excluirTarefa(tarefa.id)
  })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // A página volta a responder (nada ficou travado atrás).
  await escolherModo(page, 'Lista')
})

test('modo Lista: o chevron continua expandindo na linha, sem popup', async ({ page }) => {
  await escolherModo(page, 'Lista')
  const chevron = page.getByRole('button', { name: new RegExp(`^Subetapas de ${TAREFA}`) })
  await chevron.click()
  await expect(chevron).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('[data-alvo-subetapa]')).toHaveCount(TOTAL)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})
