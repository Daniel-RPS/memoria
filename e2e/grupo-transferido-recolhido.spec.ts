import { expect, test, type Locator, type Page } from '@playwright/test'
import { irParaNotas } from './ir-pela-roda.ts'

/**
 * Grupo transferido para outro dia chega RECOLHIDO no destino (Semana e Dia), mesmo que o destino
 * seja hoje ou que o original esteja aberto. Depois disso vale a escolha do usuário: aberto
 * continua aberto ao sair e voltar ou recarregar. O card de origem não muda.
 */

const SEGUNDA = '2026-11-30'
const SEXTA = '2026-12-04'
const SABADO = '2026-12-05'
const COLUNA_SEXTA = 'sexta-feira, 4 de dezembro'
const COLUNA_SABADO = 'sábado, 5 de dezembro'

interface ModuloGrupos {
  criarGrupo: (dados: { titulo: string; data: string }) => Promise<{ id: string }>
  criarItem: (cardId: string, titulo: string) => Promise<{ id: string }>
  definirConclusaoItem: (id: string, concluido: boolean) => Promise<unknown>
}

/** Cria o grupo com dois pendentes e um feito, pelos módulos do próprio app. */
async function semearGrupo(page: Page, titulo: string, data: string) {
  await page.evaluate(
    async ({ titulo, data }) => {
      const caminho = '/src/db/repositories/group-repository.ts'
      const grupos = (await import(/* @vite-ignore */ caminho)) as ModuloGrupos
      const card = await grupos.criarGrupo({ titulo, data })
      await grupos.criarItem(card.id, 'Primeiro pendente')
      await grupos.criarItem(card.id, 'Segundo pendente')
      const feito = await grupos.criarItem(card.id, 'Já feito')
      await grupos.definirConclusaoItem(feito.id, true)
    },
    { titulo, data },
  )
}

function coluna(page: Page, nome: string) {
  return page.getByRole('region', { name: nome })
}

/** Aperta no cabeçalho do card e solta no meio da lista de pendentes do dia de destino. */
async function arrastar(page: Page, origem: Locator, destino: Locator) {
  const de = (await origem.boundingBox())!
  const para = (await destino.getByRole('list', { name: /^Pendentes de / }).boundingBox())!
  await page.mouse.move(de.x + de.width / 2, de.y + de.height / 2)
  await page.mouse.down()
  await page.mouse.move(de.x + de.width / 2 + 8, de.y + de.height / 2 + 8, { steps: 4 })
  await page.mouse.move(para.x + para.width / 2, para.y + Math.min(para.height / 2, 60), {
    steps: 20,
  })
  await page.mouse.up()
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${SEXTA}T10:00:00-03:00`))
})

test('Semana: arrastar "APP API" aberto de sexta para sábado chega recolhido e lembra a abertura', async ({
  page,
}) => {
  await page.goto(`/semana/${SEGUNDA}`)
  await semearGrupo(page, 'APP API', SEXTA)
  const sexta = coluna(page, COLUNA_SEXTA)
  // Sexta é hoje: abre aberto.
  await expect(sexta.getByRole('button', { name: 'Recolher APP API' })).toBeVisible()

  await arrastar(
    page,
    sexta.getByRole('button', { name: /^Grupo APP API, / }),
    coluna(page, COLUNA_SABADO),
  )

  await expect(page.getByText('2 itens levados para amanhã')).toBeVisible()
  const sabado = coluna(page, COLUNA_SABADO)
  await expect(sabado.getByRole('button', { name: 'Expandir APP API' })).toBeVisible()
  await expect(sabado.getByRole('list', { name: 'Itens de APP API' })).toHaveCount(0)
  // A origem não muda.
  await expect(sexta.getByRole('button', { name: 'Recolher APP API' })).toBeVisible()

  await sabado.getByRole('button', { name: 'Expandir APP API' }).click()
  await expect(sabado.getByRole('button', { name: 'Recolher APP API' })).toBeVisible()

  await irParaNotas(page)
  await page.goBack()
  await expect(coluna(page, COLUNA_SABADO)).toBeVisible()
  await expect(
    coluna(page, COLUNA_SABADO).getByRole('button', { name: 'Recolher APP API' }),
  ).toBeVisible()
})

test('Dia: levar os pendentes de "MemorIA" aberto para amanhã chega recolhido e lembra a abertura', async ({
  page,
}) => {
  await page.goto(`/dia/${SEXTA}`)
  await semearGrupo(page, 'MemorIA', SEXTA)
  const card = page.getByRole('region', { name: 'Grupo MemorIA' })
  await card.getByRole('button', { name: 'Abrir MemorIA' }).click()
  await expect(card.getByRole('button', { name: 'Recolher MemorIA' })).toBeVisible()

  await page.getByRole('button', { name: 'Mais ações para o grupo MemorIA' }).click()
  await page.getByRole('menuitem', { name: 'Levar pendentes para amanhã' }).click()
  await expect(page.getByText('2 itens levados para o dia seguinte')).toBeVisible()
  // A origem não muda.
  await expect(card.getByRole('button', { name: 'Recolher MemorIA' })).toBeVisible()

  await page.goto(`/dia/${SABADO}`)
  const amanha = page.getByRole('region', { name: 'Grupo MemorIA' })
  await expect(amanha.getByRole('button', { name: 'Abrir MemorIA' })).toBeVisible()
  await expect(amanha.getByRole('list', { name: 'Itens de MemorIA' })).toHaveCount(0)

  await amanha.getByRole('button', { name: 'Abrir MemorIA' }).click()
  await expect(amanha.getByRole('button', { name: 'Recolher MemorIA' })).toBeVisible()

  await page.reload()
  await expect(
    page.getByRole('region', { name: 'Grupo MemorIA' }).getByRole('button', {
      name: 'Recolher MemorIA',
    }),
  ).toBeVisible()
})
