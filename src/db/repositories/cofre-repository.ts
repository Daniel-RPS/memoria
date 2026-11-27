import { db } from '@/db/database'
import type { DadoCifrado, VaultEntry, VaultMeta } from '@/db/types'
import { agora } from '@/db/repositories/ordenacao'
import {
  cifrarTexto,
  criarConfiguracaoCofre,
  decifrarTexto,
  destravarComSenhaMestra,
} from '@/lib/cofre-cripto'
import { ErroDeValidacao } from '@/lib/erros'

export const ID_META_COFRE = 'cofre'
export const TAMANHO_MINIMO_SENHA_MESTRA = 6

export interface EntradaDoCofre {
  id: string
  origem: string
  senhaCifrada: DadoCifrado
  criadoEm: string
  atualizadoEm: string
}

export async function obterConfiguracaoCofre(): Promise<VaultMeta | undefined> {
  return db.vaultMeta.get(ID_META_COFRE)
}

/**
 * Configura a senha mestra do Cofre pela primeira vez.
 * A derivação PBKDF2 acontece fora da transação Dexie; a senha mestra nunca é salva.
 */
export async function inicializarCofre(senhaMestra: string): Promise<CryptoKey> {
  if (senhaMestra.length < TAMANHO_MINIMO_SENHA_MESTRA) {
    throw new ErroDeValidacao(
      `A senha mestra deve ter pelo menos ${TAMANHO_MINIMO_SENHA_MESTRA} caracteres.`,
    )
  }
  const existente = await db.vaultMeta.get(ID_META_COFRE)
  if (existente) {
    throw new ErroDeValidacao('O cofre já foi configurado neste navegador.')
  }
  const { configuracao, chave } = await criarConfiguracaoCofre(senhaMestra)
  const momento = agora()
  const meta: VaultMeta = {
    id: ID_META_COFRE,
    ...configuracao,
    criadoEm: momento,
    atualizadoEm: momento,
  }
  await db.vaultMeta.add(meta)
  return chave
}

/** Valida a senha mestra contra o verificador cifrado e devolve a chave apenas em memória. */
export async function verificarEDestravarCofre(senhaMestra: string): Promise<CryptoKey | null> {
  if (!senhaMestra) return null
  const meta = await db.vaultMeta.get(ID_META_COFRE)
  if (!meta) return null
  return destravarComSenhaMestra(senhaMestra, meta)
}

/** Lista as entradas com a origem decifrada; as senhas permanecem cifradas até o uso. */
export async function listarEntradasDoCofre(chave: CryptoKey): Promise<EntradaDoCofre[]> {
  const registros = await db.vaultEntries.orderBy('criadoEm').toArray()
  return Promise.all(
    registros.map(async (registro) => ({
      id: registro.id,
      origem: await decifrarTexto(chave, registro.origemCifrada),
      senhaCifrada: registro.senhaCifrada,
      criadoEm: registro.criadoEm,
      atualizadoEm: registro.atualizadoEm,
    })),
  )
}

/** Cifra origem e senha separadamente com AES-GCM e persiste no IndexedDB. */
export async function criarEntradaNoCofre(
  chave: CryptoKey,
  dados: { origem: string; senha: string },
): Promise<VaultEntry> {
  const origem = dados.origem.trim()
  if (!origem || dados.senha.trim().length === 0) {
    throw new ErroDeValidacao('Preencha a origem e a senha.')
  }
  const [origemCifrada, senhaCifrada] = await Promise.all([
    cifrarTexto(chave, origem),
    cifrarTexto(chave, dados.senha),
  ])
  const momento = agora()
  const entrada: VaultEntry = {
    id: crypto.randomUUID(),
    origemCifrada,
    senhaCifrada,
    criadoEm: momento,
    atualizadoEm: momento,
  }
  await db.vaultEntries.add(entrada)
  return entrada
}

export async function decifrarSenhaDoCofre(
  chave: CryptoKey,
  entrada: Pick<EntradaDoCofre, 'senhaCifrada'>,
): Promise<string> {
  return decifrarTexto(chave, entrada.senhaCifrada)
}

export async function excluirEntradaDoCofre(id: string): Promise<void> {
  await db.vaultEntries.delete(id)
}
