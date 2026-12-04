import { expect, test, type Page } from '@playwright/test'
import { expandirGrupos } from './expandir-grupos.ts'

/**
 * ADIAR leva só as subetapas pendentes; VOLTAR (dia anterior) não deixa marcador e o card do
 * grupo que fica vazio some do dia de origem.
 */

const HOJE = '2026-12-04'
const AMANHA = '2026-12-05'
const GRUPO = 'Simulador POOSE'
const ITEM = '3.Configuração'

interface ModuloGrupos {
  criarGrupo: (dados: { titulo: string; data: string }) => Promise<{ id: string }>
  criarItem: (cardId: string, titulo: string) => Promise<{ id: string }>
  copiarItens: (ids: string[], destino: string) => Promise<unknown>
}

interface ModuloSubetapas {
  criarSubtarefa: (dados: { taskId: string; titulo: string; concluida?: boolean }) => Promise<{
    id: string
  }>
}

async function abrirDia(page: Page, data: string) {
  await page.goto(`/dia/${data}`)
  await expect(page.getByRole('region', { name: 'Tarefas do dia' })).toBeVisible()
}

function cardDoGrupo(page: Page) {
  return page.getByRole('region', { name: `Grupo ${GRUPO}` })
}

function itemDoGrupo(page: Page) {
  return cardDoGrupo(page).getByRole('listitem').filter({ hasText: ITEM }).first()
}

async function escolherNoMenu(page: Page, opcao: string) {
  await itemDoGrupo(page)
    .getByRole('button', { name: `Mais ações para ${ITEM}` })
    .click()
  await page.getByRole('menuitem', { name: opcao, exact: true }).click()
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${HOJE}T10:00:00-03:00`))
  await page.goto(`/dia/${HOJE}`)
})

test('adiar "3.Configuração" (5 feitas + 1 pendente) para amanhã: amanhã mostra 0/1', async ({
  page,
}) => {
  await page.evaluate(
    async ({ hoje, grupo, item }) => {
      const importar = (caminho: string) => import(/* @vite-ignore */ caminho)
      const grupos = (await importar('/src/db/repositories/group-repository.ts')) as ModuloGrupos
      const subetapas = (await importar(
        '/src/db/repositories/subtask-repository.ts',
      )) as ModuloSubetapas
      const card = await grupos.criarGrupo({ titulo: grupo, data: hoje })
      const { id } = await grupos.criarItem(card.id, item)
      for (const n of [1, 2, 3, 4, 5]) {
        await subetapas.criarSubtarefa({ taskId: id, titulo: `3.${n} - feita`, concluida: true })
      }
      await subetapas.criarSubtarefa({ taskId: id, titulo: '3.1.1 - Porta não acompanha' })
    },
    { hoje: HOJE, grupo: GRUPO, item: ITEM },
  )
  await abrirDia(page, HOJE)
  await expandirGrupos(page)
  await expect(
    itemDoGrupo(page).getByRole('button', { name: `Subetapas de ${ITEM}: 5 de 6 concluídas` }),
  ).toHaveText('5/6')

  await escolherNoMenu(page, 'Adiar para amanhã')
  await expect(page.getByText('1 item levado para o dia seguinte')).toBeVisible()

  await abrirDia(page, AMANHA)
  await expandirGrupos(page)
  const contagem = itemDoGrupo(page).getByRole('button', {
    name: `Subetapas de ${ITEM}: 0 de 1 concluídas`,
  })
  await expect(contagem).toHaveText('0/1')

  // A origem fica com as 5 feitas.
  await abrirDia(page, HOJE)
  await expandirGrupos(page)
  await expect(
    itemDoGrupo(page).getByRole('button', { name: `Subetapas de ${ITEM}: 5 de 5 concluídas` }),
  ).toHaveText('5/5')
})

test('mover um item de 11/12 para 09/12: 11/12 fica sem marcador e sem o card do grupo', async ({
  page,
}) => {
  await page.evaluate(
    async ({ amanha, grupo, item }) => {
      const caminho = '/src/db/repositories/group-repository.ts'
      const grupos = (await import(/* @vite-ignore */ caminho)) as ModuloGrupos
      const card = await grupos.criarGrupo({ titulo: grupo, data: amanha })
      const { id } = await grupos.criarItem(card.id, item)
      // O teste do usuário: levado para 11/12 por engano.
      await grupos.copiarItens([id], '2026-12-11')
    },
    { amanha: AMANHA, grupo: GRUPO, item: ITEM },
  )
  await abrirDia(page, '2026-12-11')
  await expandirGrupos(page)
  await escolherNoMenu(page, 'Mover para outro dia…')
  await page
    .getByRole('dialog', { name: 'Mover item para outro dia' })
    .locator('[data-day="09/12/2026"]')
    .click()
  await expect(cardDoGrupo(page)).toHaveCount(0)

  await abrirDia(page, '2026-12-09')
  await expect(cardDoGrupo(page)).toBeVisible()

  // O dia de origem do adiamento (05/12) continua com o marcador, agora apontando para 09/12.
  await abrirDia(page, AMANHA)
  await expandirGrupos(page)
  await expect(itemDoGrupo(page).getByText('transferido para 09/12')).toBeVisible()
})
