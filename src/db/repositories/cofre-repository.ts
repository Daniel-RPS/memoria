import { db } from '@/db/database'
import type { DadoCifrado, VaultEntry, VaultMeta, VaultSession } from '@/db/types'
import { agora } from '@/db/repositories/ordenacao'
import {
  cifrarTexto,
  criarConfiguracaoCofre,
  decifrarTexto,
  destravarComSenhaMestra,
  isChaveDaConfiguracao,
} from '@/lib/cofre-cripto'
import { emailParaSalvar, tituloParaSalvar } from '@/domain/cofre'
import { ErroDeValidacao } from '@/lib/erros'

export const ID_META_COFRE = 'cofre'
export const TAMANHO_MINIMO_SENHA_MESTRA = 6

export interface EntradaDoCofre {
  id: string
  origem: string
  /** Vazio quando a senha não tem email. */
  email: string
  senhaCifrada: DadoCifrado
  /** Gravada com outra chave: não dá para ler, só excluir. */
  isIlegivel: boolean
  criadoEm: string
  atualizadoEm: string
}

export interface EstadoDoCofre {
  hasConfiguracao: boolean
  /** Chave guardada do cofre atual; `null` com o cofre bloqueado. */
  chave: CryptoKey | null
}

/** Se há cofre e, quando desbloqueado, a chave. Chave de outro cofre (outro salt) não vale. */
export async function obterEstadoDoCofre(): Promise<EstadoDoCofre> {
  return db.transaction('r', db.vaultMeta, db.vaultSession, async () => {
    const meta = await db.vaultMeta.get(ID_META_COFRE)
    const sessao = await db.vaultSession.get(ID_META_COFRE)
    return {
      hasConfiguracao: meta !== undefined,
      chave: meta && sessao?.salt === meta.salt ? sessao.chave : null,
    }
  })
}

function criarSessao(chave: CryptoKey, salt: string): VaultSession {
  const momento = agora()
  return { id: ID_META_COFRE, salt, chave, criadoEm: momento, atualizadoEm: momento }
}

/** Esquece a chave guardada: o cofre volta a pedir a senha mestra. */
export async function bloquearCofre(): Promise<void> {
  await db.vaultSession.delete(ID_META_COFRE)
}

/** Confere, antes de gravar, que a chave é a do cofre atual (ele pode ter sido restaurado). */
async function exigirChaveAtual(chave: CryptoKey): Promise<VaultMeta> {
  const meta = await db.vaultMeta.get(ID_META_COFRE)
  if (!meta || !(await isChaveDaConfiguracao(chave, meta))) {
    throw new ErroDeValidacao('O cofre mudou. Bloqueie e desbloqueie de novo para continuar.')
  }
  return meta
}

/** Grava só se o cofre continuar o mesmo de quando os dados foram cifrados. */
async function gravarNoCofre<T>(meta: VaultMeta, gravar: () => PromiseLike<T>): Promise<T> {
  return db.transaction('rw', db.vaultMeta, db.vaultEntries, async () => {
    const atual = await db.vaultMeta.get(ID_META_COFRE)
    if (atual?.salt !== meta.salt) {
      throw new ErroDeValidacao('O cofre mudou. Bloqueie e desbloqueie de novo para continuar.')
    }
    return gravar()
  })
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
  await db.transaction('rw', db.vaultMeta, db.vaultSession, async () => {
    await db.vaultMeta.add(meta)
    await db.vaultSession.put(criarSessao(chave, meta.salt))
  })
  return chave
}

/**
 * Valida a senha mestra contra o verificador cifrado e guarda a chave (não extraível) para o
 * cofre continuar desbloqueado até `bloquearCofre`. A senha mestra nunca é salva.
 */
export async function verificarEDestravarCofre(senhaMestra: string): Promise<CryptoKey | null> {
  if (!senhaMestra) return null
  const meta = await db.vaultMeta.get(ID_META_COFRE)
  if (!meta) return null
  const chave = await destravarComSenhaMestra(senhaMestra, meta)
  if (chave) await db.vaultSession.put(criarSessao(chave, meta.salt))
  return chave
}

async function decifrarRotulos(chave: CryptoKey, registro: VaultEntry) {
  try {
    const [origem, email] = await Promise.all([
      decifrarTexto(chave, registro.origemCifrada),
      registro.emailCifrado ? decifrarTexto(chave, registro.emailCifrado) : '',
    ])
    return { origem, email, isIlegivel: false }
  } catch {
    return { origem: '', email: '', isIlegivel: true }
  }
}

/**
 * Lista as entradas com origem e email decifrados; as senhas permanecem cifradas até o uso.
 * Um registro ilegível não impede de ler os outros.
 */
export async function listarEntradasDoCofre(chave: CryptoKey): Promise<EntradaDoCofre[]> {
  const registros = await db.vaultEntries.orderBy('criadoEm').toArray()
  return Promise.all(
    registros.map(async (registro) => ({
      id: registro.id,
      ...(await decifrarRotulos(chave, registro)),
      senhaCifrada: registro.senhaCifrada,
      criadoEm: registro.criadoEm,
      atualizadoEm: registro.atualizadoEm,
    })),
  )
}

/** Cifra origem, email (se houver) e senha separadamente com AES-GCM e persiste no IndexedDB. */
export async function criarEntradaNoCofre(
  chave: CryptoKey,
  dados: { origem: string; email?: string; senha: string },
): Promise<VaultEntry> {
  const origem = dados.origem.trim()
  if (!origem || dados.senha.trim().length === 0) {
    throw new ErroDeValidacao('Preencha a origem e a senha.')
  }
  const meta = await exigirChaveAtual(chave)
  const email = dados.email?.trim()
  const [origemCifrada, emailCifrado, senhaCifrada] = await Promise.all([
    cifrarTexto(chave, origem),
    email ? cifrarTexto(chave, email) : undefined,
    cifrarTexto(chave, dados.senha),
  ])
  const momento = agora()
  const entrada: VaultEntry = {
    id: crypto.randomUUID(),
    origemCifrada,
    ...(emailCifrado && { emailCifrado }),
    senhaCifrada,
    criadoEm: momento,
    atualizadoEm: momento,
  }
  await gravarNoCofre(meta, () => db.vaultEntries.add(entrada))
  return entrada
}

/** Troca o título; vazio ou igual ao atual não grava nada. */
export async function editarTituloNoCofre(
  chave: CryptoKey,
  entrada: Pick<EntradaDoCofre, 'id' | 'origem'>,
  digitado: string,
): Promise<void> {
  const titulo = tituloParaSalvar(digitado, entrada.origem)
  if (titulo === null) return
  const meta = await exigirChaveAtual(chave)
  const origemCifrada = await cifrarTexto(chave, titulo)
  await gravarNoCofre(meta, () =>
    db.vaultEntries.update(entrada.id, { origemCifrada, atualizadoEm: agora() }),
  )
}

/** Troca o email; vazio apaga. */
export async function editarEmailNoCofre(
  chave: CryptoKey,
  entrada: Pick<EntradaDoCofre, 'id' | 'email'>,
  digitado: string,
): Promise<void> {
  const email = emailParaSalvar(digitado, entrada.email)
  if (email === null) return
  const meta = await exigirChaveAtual(chave)
  const emailCifrado = email ? await cifrarTexto(chave, email) : undefined
  await gravarNoCofre(meta, () =>
    db.vaultEntries.update(entrada.id, { emailCifrado, atualizadoEm: agora() }),
  )
}

export async function editarSenhaNoCofre(
  chave: CryptoKey,
  id: string,
  senha: string,
): Promise<void> {
  if (!senha.trim()) {
    throw new ErroDeValidacao('Digite a nova senha.')
  }
  const meta = await exigirChaveAtual(chave)
  const senhaCifrada = await cifrarTexto(chave, senha)
  await gravarNoCofre(meta, async () => {
    const alterados = await db.vaultEntries.update(id, { senhaCifrada, atualizadoEm: agora() })
    if (!alterados) throw new ErroDeValidacao('Esta entrada foi removida do cofre.')
  })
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
