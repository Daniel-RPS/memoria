import { beforeEach, expect, it } from 'vitest'
import { db } from '@/db/database'
import { importarDados } from '@/db/repositories/backup-repository'
import {
  bloquearCofre,
  criarEntradaNoCofre,
  editarEmailNoCofre,
  editarTituloNoCofre,
  inicializarCofre,
  listarEntradasDoCofre,
  obterEstadoDoCofre,
} from '@/db/repositories/cofre-repository'
import { avisoDeEmail } from '@/domain/cofre'
import { lerBackup } from '@/lib/backup'

beforeEach(async () => {
  await Promise.all(db.tables.map((tabela) => tabela.clear()))
})

it('edita título e email cifrados, guarda a chave até bloquear e resiste à troca do cofre', async () => {
  const chave = await inicializarCofre('mestra-teste')
  await criarEntradaNoCofre(chave, { origem: 'Antigo', senha: 'segredo' })
  const ler = async () => (await listarEntradasDoCofre(chave))[0]
  expect(await ler()).toMatchObject({ origem: 'Antigo', email: '' })

  await editarTituloNoCofre(chave, await ler(), '  Novo  ')
  await editarTituloNoCofre(chave, await ler(), '   ')
  await editarEmailNoCofre(chave, await ler(), 'ana@exemplo.com')
  expect(await ler()).toMatchObject({ origem: 'Novo', email: 'ana@exemplo.com' })
  expect(JSON.stringify(await db.vaultEntries.toArray())).not.toContain('ana@exemplo.com')
  expect(avisoDeEmail('ana@')).not.toBeNull()
  expect(avisoDeEmail('')).toBeNull()

  // A chave guardada não é extraível e abre o cofre sem a senha.
  const { chave: guardada } = await obterEstadoDoCofre()
  if (!guardada) throw new Error('O cofre deveria estar desbloqueado.')
  expect(guardada.extractable).toBe(false)
  expect((await listarEntradasDoCofre(guardada))[0].origem).toBe('Novo')

  // Backup anterior ao Cofre mantém o Cofre, ainda desbloqueado.
  const tabelas = Object.fromEntries(
    ['categories', 'tasks', 'subtasks', 'procedures', 'notes', 'attachments'].map((nome) => [
      nome,
      [],
    ]),
  )
  const base = { app: 'MemorIA', versaoBanco: 17, exportadoEm: '2026-11-20T12:00:00.000Z' }
  const antigo = lerBackup(JSON.stringify({ ...base, formato: 18, tabelas }), db.verno)
  if (!antigo.isValido) throw new Error(antigo.mensagem)
  await importarDados(antigo.backup)
  expect((await obterEstadoDoCofre()).chave).not.toBeNull()
  expect(await ler()).toMatchObject({ origem: 'Novo', email: 'ana@exemplo.com' })

  await editarEmailNoCofre(chave, await ler(), '')
  expect((await db.vaultEntries.toArray())[0].emailCifrado).toBeUndefined()

  await bloquearCofre()
  expect((await obterEstadoDoCofre()).chave).toBeNull()

  // Cofre trocado: a chave velha não grava, e o registro antigo não derruba a leitura.
  await db.vaultMeta.clear()
  const outra = await inicializarCofre('outra-mestra')
  await expect(criarEntradaNoCofre(chave, { origem: 'X', senha: 'y' })).rejects.toThrow(
    'O cofre mudou',
  )
  expect((await listarEntradasDoCofre(outra))[0].isIlegivel).toBe(true)
})
