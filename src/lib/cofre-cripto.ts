import type { DadoCifrado } from '@/db/types'

/** Iterações PBKDF2 recomendadas (OWASP) para HMAC-SHA-256. */
export const ITERACOES_PBKDF2 = 310_000

const TAMANHO_SALT_BYTES = 16
const TAMANHO_IV_BYTES = 12
const TEXTO_VERIFICADOR = 'memoria-cofre-verificado-v1'

const codificador = new TextEncoder()
const decodificador = new TextDecoder()

function bytesParaBase64(bytes: Uint8Array): string {
  let binario = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binario += String.fromCharCode(bytes[i])
  }
  return btoa(binario)
}

function base64ParaBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binario = atob(base64)
  const buffer = new ArrayBuffer(binario.length)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < binario.length; i += 1) {
    bytes[i] = binario.charCodeAt(i)
  }
  return bytes
}

function exigirWebCrypto(): SubtleCrypto {
  if (typeof globalThis.crypto?.subtle === 'undefined') {
    throw new Error('Criptografia indisponível neste ambiente.')
  }
  return globalThis.crypto.subtle
}

export function gerarSaltBase64(): string {
  const salt = new Uint8Array(TAMANHO_SALT_BYTES)
  globalThis.crypto.getRandomValues(salt)
  return bytesParaBase64(salt)
}

/**
 * Deriva uma CryptoKey AES-256-GCM não exportável a partir da senha mestra via PBKDF2.
 * A senha mestra nunca é armazenada.
 */
export async function derivarChaveCofre(
  senhaMestra: string,
  saltBase64: string,
  iteracoes = ITERACOES_PBKDF2,
): Promise<CryptoKey> {
  const subtle = exigirWebCrypto()
  const material = await subtle.importKey(
    'raw',
    codificador.encode(senhaMestra),
    { name: 'PBKDF2' },
    false,
    ['deriveKey'],
  )
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: base64ParaBytes(saltBase64),
      iterations: iteracoes,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** Cifra um texto em UTF-8 com AES-256-GCM usando IV aleatório de 96 bits. */
export async function cifrarTexto(chave: CryptoKey, texto: string): Promise<DadoCifrado> {
  const subtle = exigirWebCrypto()
  const ivBuffer = new ArrayBuffer(TAMANHO_IV_BYTES)
  const iv = new Uint8Array(ivBuffer)
  globalThis.crypto.getRandomValues(iv)
  const cifrado = await subtle.encrypt({ name: 'AES-GCM', iv }, chave, codificador.encode(texto))
  return {
    iv: bytesParaBase64(iv),
    dados: bytesParaBase64(new Uint8Array(cifrado)),
  }
}

/** Decifra um bloco AES-256-GCM. Lança erro genérico se a chave não corresponder ou os dados estiverem íntegros inválidos. */
export async function decifrarTexto(chave: CryptoKey, cifrado: DadoCifrado): Promise<string> {
  const subtle = exigirWebCrypto()
  const limpo = await subtle.decrypt(
    { name: 'AES-GCM', iv: base64ParaBytes(cifrado.iv) },
    chave,
    base64ParaBytes(cifrado.dados),
  )
  return decodificador.decode(limpo)
}

export interface ConfiguracaoInicialCofre {
  salt: string
  iteracoes: number
  verificador: DadoCifrado
}

/** Gera salt, deriva a chave em memória e cria o token cifrado para validação futura da senha mestra. */
export async function criarConfiguracaoCofre(
  senhaMestra: string,
  iteracoes = ITERACOES_PBKDF2,
): Promise<{ configuracao: ConfiguracaoInicialCofre; chave: CryptoKey }> {
  const salt = gerarSaltBase64()
  const chave = await derivarChaveCofre(senhaMestra, salt, iteracoes)
  const verificador = await cifrarTexto(chave, TEXTO_VERIFICADOR)
  return {
    configuracao: { salt, iteracoes, verificador },
    chave,
  }
}

/** Se a chave abre o verificador desta configuração (ou seja, pertence a este cofre). */
export async function isChaveDaConfiguracao(
  chave: CryptoKey,
  configuracao: Pick<ConfiguracaoInicialCofre, 'verificador'>,
): Promise<boolean> {
  try {
    return (await decifrarTexto(chave, configuracao.verificador)) === TEXTO_VERIFICADOR
  } catch {
    return false
  }
}

/** Tenta derivar a chave e validar contra o verificador salvo; retorna `null` se a senha mestra estiver incorreta. */
export async function destravarComSenhaMestra(
  senhaMestra: string,
  configuracao: ConfiguracaoInicialCofre,
): Promise<CryptoKey | null> {
  try {
    const chave = await derivarChaveCofre(senhaMestra, configuracao.salt, configuracao.iteracoes)
    return (await isChaveDaConfiguracao(chave, configuracao)) ? chave : null
  } catch {
    return null
  }
}
