import { expect, test as base, type Locator } from '@playwright/test'
import { AGORA, HOJE, semearAjustes } from './semear-ajustes.ts'

const TAREFA = 'Mandar tal coisa às 09:00 para o pessoal do escritório'
const SEGUNDA = 'Revisar o planejamento'

interface ModuloTarefas {
  criarTarefa(dados: { data: string; titulo: string }): Promise<{ id: string }>
}

interface AlvoTarefa {
  tipo: 'tarefa'
  id: string
}

interface ModuloHorarios {
  definirHorario(alvo: AlvoTarefa, horario: string): Promise<unknown>
}

interface ModuloLembretes {
  definirAvisos(alvo: AlvoTarefa, minutos: number[]): Promise<unknown>
}

interface ModuloBanco {
  db: {
    sessions: {
      add(sessao: {
        id: string
        tarefaId: string
        inicio: string
        fim: string
        criadoEm: string
        atualizadoEm: string
      }): Promise<unknown>
    }
  }
}

const test = base.extend<{ semErros: void }>({
  semErros: [
    async ({ page }, usar) => {
      const erros: string[] = []
      page.on('pageerror', (erro) => erros.push(erro.message))
      page.on('console', (mensagem) => {
        if (mensagem.type() === 'error') erros.push(mensagem.text())
      })
      await usar()
      expect(erros).toEqual([])
    },
    { auto: true },
  ],
})

test.describe.configure({ timeout: 60_000 })

async function aceitaMenuNativo(alvo: Locator) {
  return alvo.evaluate((elemento) =>
    elemento.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
  )
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(AGORA)
  await page.goto(`/dia/${HOJE}`)
  await semearAjustes(page)
  await page.evaluate(
    async ({ data, titulo }) => {
      const caminho = '/src/db/repositories/task-repository.ts'
      const tarefas = (await import(/* @vite-ignore */ caminho)) as ModuloTarefas
      await tarefas.criarTarefa({ data, titulo })
    },
    { data: HOJE, titulo: SEGUNDA },
  )
  await page.reload()
})

test('mesmas ações, confirmação do registro clicado e retorno pelo teclado', async ({ page }) => {
  const botao = page.getByRole('button', { name: `Mais ações para ${TAREFA}`, exact: true })
  const linha = page.getByText(TAREFA, { exact: true })
  const menu = page.getByRole('menu')
  await botao.click()
  const acoes = await menu.getByRole('menuitem').allTextContents()
  expect(acoes.map((acao) => acao.trim())).toContain('Renomear')
  await page.keyboard.press('Escape')
  await expect(botao).toBeFocused()

  await linha.click({ button: 'right' })
  await expect(menu).toBeVisible()
  expect(await menu.getByRole('menuitem').allTextContents()).toEqual(acoes)
  await page.getByText(SEGUNDA, { exact: true }).click({ button: 'right' })
  await expect(menu).toHaveCount(1)
  await menu.getByRole('menuitem', { name: 'Excluir…' }).click()
  const confirmacao = page.getByRole('alertdialog')
  await expect(confirmacao).toHaveAccessibleName(`Excluir “${SEGUNDA}”?`)
  await confirmacao.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByText(SEGUNDA, { exact: true })).toBeVisible()

  await botao.focus()
  await botao.press('Shift+F10')
  await expect(menu).toBeVisible()
  await page.keyboard.press('End')
  await expect(menu.getByRole('menuitem', { name: 'Excluir…' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(botao).toBeFocused()
  await botao.click()
  await expect(menu).toBeVisible()
  await page.getByRole('link', { name: 'Início', exact: true }).click()
  await expect(menu).toHaveCount(0)
})

test('subetapa tem prioridade e campos e texto selecionado preservam o navegador', async ({
  page,
}) => {
  await page.getByText(TAREFA, { exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Adicionar subetapa' }).click()
  const campo = page.getByRole('textbox', { name: 'Nova subetapa' })
  await expect(campo).toBeFocused()
  expect(await aceitaMenuNativo(campo)).toBe(true)
  await campo.fill('Conferir o envio')
  await campo.press('Enter')
  await page.getByText('Conferir o envio', { exact: true }).click({ button: 'right' })
  const menu = page.getByRole('menu')
  await expect(menu).toHaveCount(1)
  await expect(menu.getByRole('menuitem', { name: 'Renomear' })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: 'Arquivar' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)

  const texto = page.getByText(TAREFA, { exact: true })
  const selecionado = await texto.evaluate((elemento) => {
    const intervalo = document.createRange()
    intervalo.selectNodeContents(elemento)
    const selecao = window.getSelection()
    selecao?.removeAllRanges()
    selecao?.addRange(intervalo)
    return selecao?.toString()
  })
  expect(selecionado).toBe(TAREFA)
  expect(await aceitaMenuNativo(texto)).toBe(true)
  await expect(menu).toHaveCount(0)
})

test('posiciona junto à borda, fecha ao redimensionar e preserva o tema escuro', async ({
  page,
}) => {
  await page.evaluate(() => localStorage.setItem('memoria:tema', 'escuro'))
  await page.reload()
  const linha = page.getByText(TAREFA, { exact: true })
  await expect(linha).toBeVisible()
  const janela = page.viewportSize()!
  const x = janela.width - 3
  const y = janela.height - 3
  await linha.evaluate(
    (elemento, { x, y }) =>
      elemento.dispatchEvent(
        new MouseEvent('contextmenu', {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
        }),
      ),
    { x, y },
  )
  const menu = page.getByRole('menu')
  await expect(menu).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-tema', 'escuro')
  await expect
    .poll(async () => {
      const caixa = await menu.boundingBox()
      return (
        caixa &&
        caixa.x + caixa.width <= janela.width &&
        caixa.y + caixa.height <= janela.height &&
        caixa.x + caixa.width >= x - 24 &&
        caixa.y + caixa.height >= y - 24
      )
    })
    .toBe(true)
  await page.setViewportSize({ width: janela.width - 30, height: janela.height - 30 })
  await expect(menu).toHaveCount(0)
  await linha.click({ button: 'right' })
  await expect(menu).toBeVisible()
  await page.locator('h1').click()
  await expect(menu).toHaveCount(0)
})

test('cartão de nota arquiva e oferece o menu da linha em Arquivados', async ({ page }) => {
  await page.goto('/notas')
  await page
    .getByRole('link', { name: 'Lembrete do envio', exact: true })
    .click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Arquivar', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Lembrete do envio', exact: true })).toHaveCount(0)
  await page.goto('/arquivados', { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: 'Lembrete do envio (Nota)' }).click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: 'Desarquivar' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Excluir permanentemente…' })).toBeVisible()
})

test('Semana preserva o link e conclui a tarefa certa pelo menu', async ({ page }) => {
  await page.goto(`/semana/${HOJE}`)
  const link = page.getByRole('link', { name: SEGUNDA, exact: true })
  expect(await aceitaMenuNativo(link)).toBe(true)
  const checkbox = page.getByRole('checkbox', { name: `Concluir ${SEGUNDA}`, exact: true })
  await checkbox.click({ button: 'right' })
  const menu = page.getByRole('menu')
  await expect(menu).toHaveAccessibleName(`Ações de ${SEGUNDA}`)
  await menu.getByRole('menuitem', { name: 'Concluir', exact: true }).click()
  await expect(checkbox).toHaveCount(0)
  await expect(menu).toHaveCount(0)
  await expect(
    page.getByRole('checkbox', { name: `Concluir ${TAREFA}`, exact: true }),
  ).toBeVisible()
})

test('submenu de categoria no cartão e edição de etapas pelo menu', async ({ page }) => {
  await page.getByRole('button', { name: 'Abrir Casa', exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Categoria', exact: true }).hover()
  await expect(page.getByRole('menuitemradio', { name: 'Sem categoria' })).toBeVisible()
  await page.keyboard.press('Escape')

  await page.goto('/procedimentos')
  await page
    .getByRole('link', { name: /^Github\b/ })
    .first()
    .click()
  const rotulo = page.getByText('Etapa 1', { exact: true })
  await rotulo.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Renomear etapa' }).click()
  const campo = page.getByPlaceholder('Etapa 1', { exact: true })
  await expect(campo).toBeFocused()
  expect(await aceitaMenuNativo(campo)).toBe(true)
  await campo.fill('Abrir mudança')
  await campo.press('Enter')
  await expect(page.getByText('Abrir mudança', { exact: true })).toBeVisible()
})

test('menu da gaveta de notas pode receber foco e pedir confirmação', async ({ page }) => {
  await page.getByText(TAREFA, { exact: true }).click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Ver notas (1)', exact: true }).click()
  const gaveta = page.getByRole('dialog', { name: 'Notas' })
  const cabecalho = gaveta.getByRole('group', { name: 'Ações da nota' })
  await cabecalho.press('Shift+F10')
  const contexto = gaveta.getByRole('menu')
  await expect(contexto).toBeVisible()
  await page.keyboard.press('End')
  await expect(contexto.getByRole('menuitem', { name: 'Excluir nota…' })).toBeFocused()
  await page.keyboard.press('Enter')
  const confirmacao = page.getByRole('alertdialog', { name: 'Excluir “Lembrete do envio”?' })
  await expect(confirmacao).toBeVisible()
  await confirmacao.getByRole('button', { name: 'Cancelar' }).click()
  await expect(gaveta.getByRole('textbox', { name: 'Título da nota' })).toHaveValue(
    'Lembrete do envio',
  )
})

test('sessão e aviso usam seus editores existentes', async ({ page }) => {
  await page.evaluate(
    async ({ data, titulo }) => {
      const importar = (caminho: string) => import(/* @vite-ignore */ caminho)
      const tarefas = (await importar('/src/db/repositories/task-repository.ts')) as ModuloTarefas
      const horarios = (await importar(
        '/src/db/repositories/horario-repository.ts',
      )) as ModuloHorarios
      const lembretes = (await importar(
        '/src/db/repositories/lembrete-repository.ts',
      )) as ModuloLembretes
      const banco = (await importar('/src/db/database.ts')) as ModuloBanco
      const tarefa = await tarefas.criarTarefa({ data, titulo })
      const alvo = { tipo: 'tarefa', id: tarefa.id } as const
      await horarios.definirHorario(alvo, '17:00')
      await lembretes.definirAvisos(alvo, [15])
      const inicio = new Date(`${data}T08:00:00-03:00`).toISOString()
      const fim = new Date(`${data}T08:30:00-03:00`).toISOString()
      await banco.db.sessions.add({
        id: crypto.randomUUID(),
        tarefaId: tarefa.id,
        inicio,
        fim,
        criadoEm: inicio,
        atualizadoEm: fim,
      })
    },
    { data: HOJE, titulo: 'Tarefa com sessão e aviso' },
  )

  await page.goto('/notificacoes')
  const aviso = page.getByRole('button', { name: 'Mais ações para Tarefa com sessão e aviso' })
  await aviso.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Editar avisos' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()

  await page.goto('/dados/tempo')
  const categoria = page.locator('[data-categoria-tempo="Sem categoria"]')
  await categoria.getByRole('button').first().click()
  const sessao = categoria.getByRole('button', {
    name: /^Editar sessão de Tarefa com sessão e aviso/,
  })
  await sessao.click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Editar sessão' }).click()
  await expect(page.getByRole('dialog', { name: 'Editar sessão' })).toBeVisible()
})
