import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/db/database'
import { criarEntradaNoCofre, inicializarCofre } from '@/db/repositories/cofre-repository'
import { abrirMenuDaBarra } from '@/test/menu-da-barra'
import { renderizarApp } from '@/test/renderizar-app'

describe('tela Cofre', () => {
  beforeEach(async () => {
    localStorage.clear()
    sessionStorage.clear()
    await Promise.all(db.tables.map((tabela) => tabela.clear()))
  })

  it('substitui "Em breve" em Ajustes por Cofre e navega para /cofre ao clicar', async () => {
    const usuario = userEvent.setup()
    const router = renderizarApp('/inicio')

    const menu = await abrirMenuDaBarra(usuario, 'Ajustes')
    expect(within(menu).queryByRole('menuitem', { name: 'Em breve' })).not.toBeInTheDocument()

    const itemCofre = within(menu).getByRole('menuitem', { name: 'Cofre' })
    await usuario.click(itemCofre)

    expect(router.state.location.pathname).toBe('/cofre')
    expect(await screen.findByRole('heading', { name: 'Cofre' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'Local onde você pode guardar suas senhas, esses dados ficam apenas em seu navegador',
      ),
    ).toBeInTheDocument()
  })

  it('cria senha mestra, impede formulário vazio ou duplicado, salva criptografado, revela, copia e persiste', async () => {
    const usuario = userEvent.setup()
    const escreverClipboard = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined)
    renderizarApp('/cofre')

    // Primeiro acesso: definir senha mestra
    expect(
      await screen.findByRole('heading', { name: 'Criar senha mestra do cofre' }),
    ).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Senha mestra'), 'mestra-segura')
    await usuario.type(screen.getByLabelText('Confirmar senha mestra'), 'diferente')
    await usuario.click(screen.getByRole('button', { name: 'Criar e abrir cofre' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('As senhas digitadas não coincidem.')

    await usuario.clear(screen.getByLabelText('Confirmar senha mestra'))
    await usuario.type(screen.getByLabelText('Confirmar senha mestra'), 'mestra-segura')
    await usuario.click(screen.getByRole('button', { name: 'Criar e abrir cofre' }))

    // Estado vazio após desbloquear
    expect(
      await screen.findByText(
        'Nenhuma senha guardada ainda. Clique no botão + para adicionar a primeira.',
      ),
    ).toBeInTheDocument()

    // Botão (+) abre card único e desabilita segunda abertura simultânea
    const botaoAdicionar = screen.getByRole('button', { name: 'Adicionar senha' })
    await usuario.click(botaoAdicionar)
    expect(botaoAdicionar).toBeDisabled()
    expect(screen.getAllByRole('form', { name: 'Cadastrar nova senha' })).toHaveLength(1)

    // Impede cadastro com campos vazios
    await usuario.click(screen.getByRole('button', { name: 'Pronto' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Preencha a origem e a senha.')

    // Preenche origem e senha e confirma
    await usuario.type(screen.getByPlaceholderText('Escreva da onde vem a senha...'), 'GitHub')
    await usuario.type(screen.getByPlaceholderText('Digite ou cole a senha...'), 'ghp_segredo99')
    await usuario.click(screen.getByRole('button', { name: 'Pronto' }))

    // Card fecha e registro aparece na lista
    const cabecalhoItem = await screen.findByRole('button', { name: 'GitHub' })
    expect(screen.queryByRole('form', { name: 'Cadastrar nova senha' })).not.toBeInTheDocument()
    expect(cabecalhoItem).toHaveAttribute('aria-expanded', 'false')

    // Senha não vaza em texto puro no banco nem no storage
    const registrosBanco = await db.vaultEntries.toArray()
    expect(JSON.stringify(registrosBanco)).not.toContain('ghp_segredo99')
    expect(JSON.stringify(registrosBanco)).not.toContain('mestra-segura')
    expect(JSON.stringify(localStorage)).not.toContain('ghp_segredo99')
    expect(JSON.stringify(localStorage)).not.toContain('mestra-segura')
    expect(JSON.stringify(sessionStorage)).not.toContain('ghp_segredo99')
    expect(JSON.stringify(sessionStorage)).not.toContain('mestra-segura')

    // Expande o card: senha começa oculta
    await usuario.click(cabecalhoItem)
    expect(cabecalhoItem).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('valor-senha')).toHaveTextContent('••••••••••••')

    // Revela e oculta a senha
    await usuario.click(screen.getByRole('button', { name: 'Mostrar senha' }))
    expect(await screen.findByTestId('valor-senha')).toHaveTextContent('ghp_segredo99')

    await usuario.click(screen.getByRole('button', { name: 'Ocultar senha' }))
    expect(screen.getByTestId('valor-senha')).toHaveTextContent('••••••••••••')

    // Copia a senha e exibe feedback
    await usuario.click(screen.getByRole('button', { name: 'Copiar Senha' }))
    expect(await screen.findByRole('button', { name: 'Copiada' })).toBeInTheDocument()
    expect(escreverClipboard).toHaveBeenCalledWith('ghp_segredo99')

    // Recarregar a página não pede a senha; só "Bloquear" pede
    cleanup()
    renderizarApp('/cofre')
    expect(await screen.findByRole('button', { name: 'GitHub' })).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Bloquear' }))
    expect(await screen.findByRole('heading', { name: 'Desbloquear cofre' })).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Senha mestra'), 'errada')
    await usuario.click(screen.getByRole('button', { name: 'Desbloquear' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Senha mestra incorreta.')

    await usuario.clear(screen.getByLabelText('Senha mestra'))
    await usuario.type(screen.getByLabelText('Senha mestra'), 'mestra-segura')
    await usuario.click(screen.getByRole('button', { name: 'Desbloquear' }))

    expect(await screen.findByRole('button', { name: 'GitHub' })).toBeInTheDocument()

    // Exclusão com confirmação
    await usuario.click(screen.getByRole('button', { name: 'GitHub' }))
    await usuario.click(screen.getByRole('button', { name: 'Excluir senha de GitHub' }))
    await usuario.click(screen.getByRole('button', { name: 'Confirmar' }))
    expect(await screen.findByText(/Nenhuma senha guardada ainda/)).toBeInTheDocument()
  })

  it('pesquisa as senhas só pelo título, nunca pelo email', async () => {
    const usuario = userEvent.setup()
    const chave = await inicializarCofre('mestra-segura')
    await criarEntradaNoCofre(chave, {
      origem: 'Github Poose',
      email: 'hostinger@example.com',
      senha: 'senha-um',
    })
    await criarEntradaNoCofre(chave, {
      origem: 'Hostinger',
      email: 'outra@example.com',
      senha: 'senha-dois',
    })
    renderizarApp('/cofre')

    const campo = await screen.findByRole('searchbox', { name: 'Pesquisar pelo título' })
    expect(await screen.findByRole('button', { name: 'Hostinger' })).toBeInTheDocument()

    await usuario.type(campo, 'GITHUB')
    expect(screen.getByRole('button', { name: 'Github Poose' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hostinger' })).not.toBeInTheDocument()

    // Email "hostinger@example.com" não faz o Github aparecer
    await usuario.clear(campo)
    await usuario.type(campo, 'example')
    expect(screen.getByText('Nenhuma senha com esse título.')).toBeInTheDocument()
    await usuario.clear(campo)
    await usuario.type(campo, 'hostinger')
    expect(screen.getByRole('button', { name: 'Hostinger' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Github Poose' })).not.toBeInTheDocument()

    await usuario.clear(campo)
    expect(screen.getByRole('button', { name: 'Github Poose' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hostinger' })).toBeInTheDocument()
  })

  it('edita a senha guardada com confirmação e preserva o título e o email', async () => {
    const usuario = userEvent.setup()
    const escreverClipboard = vi
      .spyOn(navigator.clipboard, 'writeText')
      .mockResolvedValue(undefined)
    const chave = await inicializarCofre('mestra-segura')
    const original = await criarEntradaNoCofre(chave, {
      origem: 'GitHub',
      email: 'pessoa@example.com',
      senha: 'senha-antiga',
    })
    renderizarApp('/cofre')

    await usuario.click(await screen.findByRole('button', { name: 'GitHub' }))
    await usuario.click(screen.getByRole('button', { name: 'Mostrar senha' }))
    expect(await screen.findByText('senha-antiga')).toBeInTheDocument()

    const editar = () =>
      usuario.click(screen.getByRole('button', { name: 'Editar senha de GitHub' }))
    await editar()
    const campo = screen.getByLabelText('Nova senha')
    expect(campo).toHaveAttribute('type', 'password')
    expect(campo).toHaveValue('')
    expect(screen.queryByText('senha-antiga')).not.toBeInTheDocument()

    await usuario.type(campo, '   ')
    await usuario.click(screen.getByRole('button', { name: 'Salvar senha' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Digite a nova senha.')
    await usuario.clear(campo)
    await usuario.type(campo, 'descartar')
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(await db.vaultEntries.get(original.id)).toEqual(original)

    await editar()
    const novaSenha = ' senha-nova! '
    await usuario.type(screen.getByLabelText('Nova senha'), novaSenha)
    await usuario.click(screen.getByRole('button', { name: 'Salvar senha' }))
    expect(await screen.findByText('Senha atualizada no cofre')).toBeInTheDocument()
    expect(screen.getByTestId('valor-senha')).toHaveTextContent('••••••••••••')

    const atual = await db.vaultEntries.get(original.id)
    expect(await db.vaultEntries.count()).toBe(1)
    expect(atual).toMatchObject({
      origemCifrada: original.origemCifrada,
      emailCifrado: original.emailCifrado,
      criadoEm: original.criadoEm,
    })
    expect(atual?.senhaCifrada).not.toEqual(original.senhaCifrada)
    expect(JSON.stringify(atual)).not.toContain(novaSenha)

    cleanup()
    renderizarApp('/cofre')
    await usuario.click(await screen.findByRole('button', { name: 'GitHub' }))
    expect(screen.getByText('pessoa@example.com')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Copiar Senha' }))
    expect(await screen.findByRole('button', { name: 'Copiada' })).toBeInTheDocument()
    expect(escreverClipboard).toHaveBeenCalledWith(novaSenha)
  })
})
