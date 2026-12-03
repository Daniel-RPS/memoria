import { expect, test, type Page } from '@playwright/test'

const HOJE = '2026-11-05'
const PRIMEIRA = 'Preparar a reunião'
const SEGUNDA = 'Revisar o orçamento'

test.describe.configure({ timeout: 60_000 })

interface ModuloTarefas {
  criarTarefa(dados: { data: string; titulo: string }): Promise<unknown>
}

interface ModuloGrupos {
  criarGrupo(dados: { data: string; titulo: string }): Promise<unknown>
}

async function abrirMesComTarefas(page: Page) {
  await page.clock.setFixedTime(new Date(`${HOJE}T10:00:00-03:00`))
  await page.goto(`/mes/${HOJE}`)
  await page.evaluate(
    async ({ data, titulos }) => {
      const importar = (caminho: string) => import(/* @vite-ignore */ caminho)
      const tarefas = (await importar('/src/db/repositories/task-repository.ts')) as ModuloTarefas
      const grupos = (await importar('/src/db/repositories/group-repository.ts')) as ModuloGrupos
      await grupos.criarGrupo({ data, titulo: 'Equipe' })
      for (const titulo of titulos) await tarefas.criarTarefa({ data, titulo })
    },
    { data: HOJE, titulos: [PRIMEIRA, SEGUNDA] },
  )
  await expect(chip(page, PRIMEIRA)).toBeVisible()
}

function chip(page: Page, titulo: string) {
  return page.getByRole('button', { name: `${titulo}. Espaço para mover; Enter abre o dia.` })
}

function acoesDoMenu(page: Page) {
  return page.getByRole('menu').getByRole('menuitem').allTextContents()
}

test('Mês usa as ações do Dia e edita apenas a tarefa clicada', async ({ page }) => {
  const erros: string[] = []
  page.on('pageerror', (erro) => erros.push(erro.message))
  page.on('console', (mensagem) => {
    if (mensagem.type() === 'error') erros.push(mensagem.text())
  })
  await abrirMesComTarefas(page)
  const primeira = chip(page, PRIMEIRA)
  const segunda = chip(page, SEGUNDA)
  await primeira.click({ button: 'right' })
  const menu = page.getByRole('menu')
  await expect(menu).toHaveAccessibleName(`Ações de ${PRIMEIRA}`)
  const acoes = await acoesDoMenu(page)
  expect(acoes.map((acao) => acao.trim())).toContain('Colocar no grupo')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(`/mes/${HOJE}`)

  await segunda.click({ button: 'right', position: { x: 3, y: 8 } })
  await expect(menu).toHaveCount(1)
  await expect(menu).toHaveAccessibleName(`Ações de ${SEGUNDA}`)
  await menu.getByRole('menuitem', { name: 'Renomear' }).click()
  const titulo = page.getByRole('textbox', { name: 'Nome da tarefa' })
  await expect(titulo).toHaveValue(SEGUNDA)
  await titulo.fill('Conferir o orçamento')
  await titulo.press('Enter')
  await expect(chip(page, 'Conferir o orçamento')).toBeVisible()
  await expect(primeira).toBeVisible()
  await expect(page).toHaveURL(`/mes/${HOJE}`)

  await primeira.press('Shift+F10')
  await menu.getByRole('menuitem', { name: 'Excluir…' }).click()
  const confirmacao = page.getByRole('alertdialog', { name: `Excluir “${PRIMEIRA}”?` })
  await expect(confirmacao).toBeVisible()
  await confirmacao.getByRole('button', { name: 'Cancelar' }).click()
  await primeira.click()
  await expect(page).toHaveURL(`/dia/${HOJE}`)
  await page.getByRole('button', { name: `Mais ações para ${PRIMEIRA}`, exact: true }).click()
  await expect(page.getByRole('menuitem', { name: 'Colocar no grupo' })).toBeVisible()
  expect(await acoesDoMenu(page)).toEqual(acoes)
  expect(erros).toEqual([])
})

test('Mês abre subetapas na grade e mantém o arrasto da tarefa', async ({ page }) => {
  await abrirMesComTarefas(page)
  const alvo = chip(page, PRIMEIRA)
  await alvo.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Adicionar subetapa' }).click()
  const popup = page.getByRole('dialog', { name: PRIMEIRA })
  const campo = popup.getByRole('textbox', { name: 'Adicionar subetapa' })
  await campo.fill('Separar documentos')
  await campo.press('Enter')
  await expect(popup.getByText('Separar documentos', { exact: true })).toBeVisible()
  await popup.getByRole('button', { name: 'Fechar' }).click()
  await expect(alvo).toBeFocused()

  const celula = page.getByRole('listitem', { name: /^sexta-feira, 6 de novembro/ })
  await expect(celula).toBeVisible()
  const origem = (await alvo.boundingBox())!
  const destino = (await celula.boundingBox())!
  await page.mouse.move(origem.x + origem.width / 2, origem.y + origem.height / 2)
  await page.mouse.down()
  await page.mouse.move(destino.x + destino.width / 2, destino.y + destino.height / 2, {
    steps: 12,
  })
  await page.mouse.up()
  await expect(celula.getByRole('button', { name: new RegExp(PRIMEIRA) })).toBeVisible()
  await expect(page).toHaveURL(`/mes/${HOJE}`)
})

test('Ano cria em 29 de fevereiro de outro ano e cancelar preserva a célula', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${HOJE}T10:00:00-03:00`))
  await page.goto('/ano/2028')
  const fevereiro = page.getByRole('region', { name: 'fevereiro', exact: true })
  const dia = fevereiro.getByRole('link', { name: '29 de fevereiro: nada marcado' })
  const vazio = fevereiro.locator('div.grid > span[aria-hidden]').last()
  expect(
    await vazio.evaluate((elemento) =>
      elemento.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
    ),
  ).toBe(true)
  await expect(page.getByRole('menu')).toHaveCount(0)

  await dia.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Criar tarefa' }).click()
  const formulario = page.getByRole('dialog', { name: 'Criar tarefa' })
  await expect(formulario).toHaveAccessibleDescription('29 de fevereiro de 2028')
  await formulario.getByRole('textbox', { name: 'Nova tarefa' }).fill('Rascunho cancelado')
  await formulario.getByRole('button', { name: 'Cancelar' }).click()
  await expect(dia).toBeFocused()
  await expect(dia).toHaveAccessibleName('29 de fevereiro: nada marcado')

  await dia.press('Shift+F10')
  await page.getByRole('menuitem', { name: 'Criar tarefa' }).click()
  const titulo = formulario.getByRole('textbox', { name: 'Nova tarefa' })
  await expect(titulo).toHaveValue('')
  await titulo.fill('Planejar o dia bissexto')
  await formulario.getByRole('button', { name: 'Criar tarefa' }).click()
  await expect(formulario).toHaveCount(0)
  const comTarefa = fevereiro.getByRole('link', { name: '29 de fevereiro: 1 pendente' })
  await expect(comTarefa).toBeVisible()
  await expect(page).toHaveURL('/ano/2028')
  await comTarefa.click()
  await expect(page).toHaveURL('/dia/2028-02-29')
  await expect(page.getByText('Planejar o dia bissexto', { exact: true })).toBeVisible()
})

test('Ano aceita trocar a data do formulário e fecha o menu ao navegar de ano', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(`${HOJE}T10:00:00-03:00`))
  await page.goto('/ano/2027')
  await page.getByRole('link', { name: '15 de fevereiro: nada marcado' }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Criar tarefa' }).click()
  const formulario = page.getByRole('dialog', { name: 'Criar tarefa' })
  await expect(formulario).toHaveAccessibleDescription('15 de fevereiro de 2027')
  await formulario.getByRole('button', { name: '15/02' }).click()
  await page
    .getByRole('dialog', { name: 'Escolher o dia' })
    .locator('[data-day="16/02/2027"]')
    .click()
  await expect(formulario).toHaveAccessibleDescription('16 de fevereiro de 2027')
  await formulario.getByRole('textbox', { name: 'Nova tarefa' }).fill('Revisão reagendada')
  await formulario.getByRole('button', { name: 'Criar tarefa' }).click()
  const dia = page.getByRole('link', { name: '16 de fevereiro: 1 pendente' })
  await expect(dia).toBeVisible()
  await expect(page.getByRole('link', { name: '15 de fevereiro: nada marcado' })).toBeVisible()
  await dia.click({ button: 'right' })
  await expect(page.getByRole('menu')).toBeVisible()
  await page.getByRole('link', { name: 'Próximo ano' }).click()
  await expect(page.getByRole('heading', { name: '2028', exact: true })).toBeVisible()
  await expect(page.getByRole('menu')).toHaveCount(0)
})
