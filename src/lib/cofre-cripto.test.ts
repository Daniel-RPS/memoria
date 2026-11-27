import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/database'
import { exportarDados, importarDados, versaoDoBanco } from '@/db/repositories/backup-repository'
import {
  criarEntradaNoCofre,
  decifrarSenhaDoCofre,
  excluirEntradaDoCofre,
  inicializarCofre,
  listarEntradasDoCofre,
  verificarEDestravarCofre,
} from '@/db/repositories/cofre-repository'
import { lerBackup } from '@/lib/backup'
import { cifrarTexto, decifrarTexto, derivarChaveCofre, gerarSaltBase64 } from '@/lib/cofre-cripto'

describe('criptografia e repositório do Cofre', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((tabela) => tabela.clear()))
  })

  it('deriva chave não exportável e cifra com IV único por operação', async () => {
    const salt = gerarSaltBase64()
    const chave = await derivarChaveCofre('senha-mestra-forte', salt, 1000)
    expect(chave.extractable).toBe(false)

    const a = await cifrarTexto(chave, 'segredo-igual')
    const b = await cifrarTexto(chave, 'segredo-igual')
    expect(a.iv).not.toBe(b.iv)
    expect(a.dados).not.toBe(b.dados)
    expect(a.dados).not.toContain('segredo-igual')
    expect(await decifrarTexto(chave, a)).toBe('segredo-igual')
    expect(await decifrarTexto(chave, b)).toBe('segredo-igual')
  })

  it('não salva senha em texto puro no banco e valida senha mestra correta/incorreta', async () => {
    const chave = await inicializarCofre('mestra-123')
    await criarEntradaNoCofre(chave, { origem: 'GitHub', senha: 'tok$n-ultra-secreto' })

    const metaSalva = await db.vaultMeta.toArray()
    expect(metaSalva).toHaveLength(1)
    expect(JSON.stringify(metaSalva)).not.toContain('mestra-123')

    const brutos = await db.vaultEntries.toArray()
    expect(brutos).toHaveLength(1)
    expect(JSON.stringify(brutos)).not.toContain('tok$n-ultra-secreto')
    expect(JSON.stringify(brutos)).not.toContain('GitHub')

    expect(await verificarEDestravarCofre('senha-errada')).toBeNull()

    const chaveReaberta = await verificarEDestravarCofre('mestra-123')
    expect(chaveReaberta).not.toBeNull()
    if (!chaveReaberta) return

    const entradas = await listarEntradasDoCofre(chaveReaberta)
    expect(entradas).toHaveLength(1)
    expect(entradas[0].origem).toBe('GitHub')
    expect(await decifrarSenhaDoCofre(chaveReaberta, entradas[0])).toBe('tok$n-ultra-secreto')

    await excluirEntradaDoCofre(entradas[0].id)
    expect(await listarEntradasDoCofre(chaveReaberta)).toHaveLength(0)
  })

  it('exporta e restaura os dados cifrados do Cofre no backup sem expor segredos', async () => {
    const chave = await inicializarCofre('mestra-backup')
    await criarEntradaNoCofre(chave, { origem: 'Banco', senha: 'pin-9876' })

    const backup = await exportarDados()
    const json = JSON.stringify(backup)
    const textoCofre = JSON.stringify({
      meta: backup.tabelas.vaultMeta,
      entries: backup.tabelas.vaultEntries,
    })
    expect(textoCofre).not.toContain('mestra-backup')
    expect(textoCofre).not.toContain('pin-9876')
    expect(textoCofre).not.toContain('Banco')

    await Promise.all(db.tables.map((tabela) => tabela.clear()))
    const leitura = lerBackup(json, versaoDoBanco())
    expect(leitura.isValido).toBe(true)
    if (!leitura.isValido) return

    await importarDados(leitura.backup)
    const chaveRestaurada = await verificarEDestravarCofre('mestra-backup')
    expect(chaveRestaurada).not.toBeNull()
    if (!chaveRestaurada) return

    const entradas = await listarEntradasDoCofre(chaveRestaurada)
    expect(entradas.map((e) => e.origem)).toEqual(['Banco'])
    expect(await decifrarSenhaDoCofre(chaveRestaurada, entradas[0])).toBe('pin-9876')
  })
})
