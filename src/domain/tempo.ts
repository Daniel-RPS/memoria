import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { db } from '@/db/database'
import { agora } from '@/db/repositories/ordenacao'
import type {
  Category,
  DataLocal,
  GroupCard,
  GroupItem,
  GroupSeries,
  Subtask,
  Task,
  TimeSession,
} from '@/db/types'
import { identidadeDaSubetapa } from '@/domain/subetapas'
import { SEM_ANDAMENTO } from '@/lib/andamento'
import { deDataLocal, paraDataLocal, somarDias } from '@/lib/datas'
import { ErroDeValidacao } from '@/lib/erros'
import { diaLocalDoMomento } from '@/lib/filtro-de-data'
import { normalizar } from '@/lib/procedimentos'
import {
  agruparDiasEmIntervalos,
  lerPeriodoDeDados,
  PERIODO_PADRAO_DADOS,
  resolverDiasDoPeriodo,
  rotuloBotaoEscolher,
  type PeriodoDeDados,
} from '@/domain/periodo'

export { lerPeriodoDeDados, PERIODO_PADRAO_DADOS, type PeriodoDeDados }

/** Chave no localStorage para lembrar o filtro de período da aba Dados. */
export const CHAVE_PERIODO_DADOS = 'memoria:dados-periodo'
export const CHAVE_PERIODO_VISAO_GERAL = 'memoria:visao-geral-periodo'

/** Sessão ligada há 4 horas ou mais aciona o aviso de "esqueci ligado". */
export const LIMITE_SESSAO_LONGA_MS = 4 * 60 * 60 * 1000

/** Rótulo do dia escolhido no filtro ("qua, 12/11"). */
export function rotuloDoDiaEscolhido(
  periodo: PeriodoDeDados | { tipo: 'dia'; dia: DataLocal },
): string | undefined {
  if ('dia' in periodo && periodo.dia) {
    return format(deDataLocal(periodo.dia), 'cccccc, dd/MM', { locale: ptBR })
  }
  if (periodo.tipo === 'escolher' && periodo.dias.length === 1) {
    return format(deDataLocal(periodo.dias[0]), 'cccccc, dd/MM', { locale: ptBR })
  }
  return undefined
}

/** Rótulo curto do botão "Escolher…" quando há um intervalo personalizado ativo (legado). */
export function rotuloDoIntervaloPersonalizado(periodo: PeriodoDeDados): string | undefined {
  if (periodo.tipo === 'escolher') return rotuloBotaoEscolher(periodo.dias)
  return undefined
}

/** Duração bruta de uma sessão em milissegundos (sessão aberta usa `agoraIso`). */
export function duracaoDaSessaoMs(
  sessao: Pick<TimeSession, 'inicio' | 'fim'>,
  agoraIso: string = new Date().toISOString(),
): number {
  const inicioMs = new Date(sessao.inicio).getTime()
  const fimMs = new Date(sessao.fim ?? agoraIso).getTime()
  if (Number.isNaN(inicioMs) || Number.isNaN(fimMs)) return 0
  return Math.max(0, fimMs - inicioMs)
}

/**
 * Rótulo compacto ao lado de "agora" na tarefa em andamento:
 * abaixo de 1 min → "agora · <1 min"; 1..59 min → "agora · 12 min"; ≥ 1h → "agora · 1h 05".
 */
export function formatarTempoAgora(ms: number): string {
  return `agora · ${formatarTempoGasto(ms)}`
}

/** "<1 min", "12 min" ou "3h 03": subetapas e "Tempo gasto" dos menus ⋯. */
export function formatarTempoGasto(ms: number): string {
  const minutos = Math.floor(Math.max(0, ms) / 60_000)
  if (minutos < 1) return '<1 min'
  if (minutos < 60) return `${minutos} min`
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  return `${horas}h ${String(resto).padStart(2, '0')}`
}

/**
 * Formata uma duração para o rodapé do menu ⋯ e para a tela Dados:
 * < 1 min (mas > 0) → "<1 min"; < 1h → "12 min"; ≥ 1h → "1h 20 min" (ou "2h" se redondo).
 */
export function formatarDuracao(ms: number): string {
  if (ms <= 0) return '0 min'
  const minutos = Math.floor(ms / 60_000)
  if (minutos < 1) return '<1 min'
  if (minutos < 60) return `${minutos} min`
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  return resto === 0 ? `${horas}h` : `${horas}h ${resto} min`
}

/** Duração resumida para o aviso de sessão longa ("9h", "5h", "1h 30 min", "45 min"). */
export function formatarDuracaoAviso(ms: number): string {
  const minutos = Math.max(1, Math.floor(ms / 60_000))
  if (minutos < 60) return `${minutos} min`
  const horas = Math.floor(minutos / 60)
  const resto = minutos % 60
  return resto === 0 ? `${horas}h` : `${horas}h ${resto} min`
}

/**
 * Formata durações de forma concisa para a rosca, centro e linha de jornada:
 * "6h 24", "1h 09", "3h", "45 min", "<1 min" ou "0 min".
 */
export function formatarDuracaoCurta(ms: number): string {
  if (ms <= 0) return '0 min'
  const totalMinutos = Math.round(ms / 60_000)
  if (totalMinutos < 1) return '<1 min'
  if (totalMinutos < 60) return `${totalMinutos} min`
  const horas = Math.floor(totalMinutos / 60)
  const restoMinutos = totalMinutos % 60
  if (restoMinutos === 0) return `${horas}h`
  return `${horas}h ${String(restoMinutos).padStart(2, '0')}`
}

/** Formata percentual com até uma casa decimal ("41,7%", "25%", "0%"). */
export function formatarPercentual(pct: number): string {
  if (pct <= 0) return '0%'
  const valor = Number(pct.toFixed(1))
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
}

/** Início (00:00 do 1º dia) e fim exclusivo (00:00 do dia seguinte ao último) em ms locais. */
export function limitesDoIntervaloLocal(
  inicio: DataLocal,
  fim: DataLocal,
): { inicioMs: number; fimMs: number } {
  const [de, ate] = inicio <= fim ? [inicio, fim] : [fim, inicio]
  return {
    inicioMs: deDataLocal(de).getTime(),
    fimMs: deDataLocal(somarDias(ate, 1)).getTime(),
  }
}

export interface TrechoDeSessao {
  inicioMs: number
  fimMs: number
  duracaoMs: number
}

/**
 * Corta a sessão pelo intervalo `[inicioIntervaloMs, fimIntervaloMs]`.
 * Devolve `null` se a sessão não toca o intervalo.
 */
export function cortarSessaoNoIntervalo(
  sessao: Pick<TimeSession, 'inicio' | 'fim'>,
  inicioIntervaloMs: number,
  fimIntervaloMs: number,
  agoraIso: string = new Date().toISOString(),
): TrechoDeSessao | null {
  const inicioSessaoMs = new Date(sessao.inicio).getTime()
  const fimSessaoMs = new Date(sessao.fim ?? agoraIso).getTime()
  if (Number.isNaN(inicioSessaoMs) || Number.isNaN(fimSessaoMs) || fimSessaoMs <= inicioSessaoMs) {
    return null
  }
  const inicioMs = Math.max(inicioSessaoMs, inicioIntervaloMs)
  const fimMs = Math.min(fimSessaoMs, fimIntervaloMs)
  if (fimMs <= inicioMs) return null
  return { inicioMs, fimMs, duracaoMs: fimMs - inicioMs }
}

export interface FatiaDiariaDeSessao extends TrechoDeSessao {
  data: DataLocal
}

/**
 * Fatia uma sessão dia a dia na meia-noite local (opcionalmente já cortada por um intervalo de
 * datas locais). Uma sessão das 23h às 01h vira duas fatias: 1h no primeiro dia e 1h no segundo.
 */
export function fatiarSessaoPorDiaLocal(
  sessao: Pick<TimeSession, 'inicio' | 'fim'>,
  agoraIso: string = new Date().toISOString(),
  intervalo?: { inicio: DataLocal; fim: DataLocal },
): FatiaDiariaDeSessao[] {
  const limites = intervalo
    ? limitesDoIntervaloLocal(intervalo.inicio, intervalo.fim)
    : { inicioMs: -Infinity, fimMs: Infinity }
  const trecho = cortarSessaoNoIntervalo(sessao, limites.inicioMs, limites.fimMs, agoraIso)
  if (!trecho) return []

  const fatias: FatiaDiariaDeSessao[] = []
  let cursorMs = trecho.inicioMs
  while (cursorMs < trecho.fimMs) {
    const data = paraDataLocal(new Date(cursorMs))
    const proximaMeiaNoiteMs = deDataLocal(somarDias(data, 1)).getTime()
    const fimDaFatiaMs = Math.min(trecho.fimMs, proximaMeiaNoiteMs)
    if (fimDaFatiaMs > cursorMs) {
      fatias.push({
        data,
        inicioMs: cursorMs,
        fimMs: fimDaFatiaMs,
        duracaoMs: fimDaFatiaMs - cursorMs,
      })
    }
    cursorMs = fimDaFatiaMs
  }
  return fatias
}

export interface DadosDeTempo {
  sessoes: TimeSession[]
  tarefas: Task[]
  itens: GroupItem[]
  cards: GroupCard[]
  series: GroupSeries[]
  categorias: Category[]
  /** Só para dar nome às sessões de subetapa. */
  subetapas?: Subtask[]
}

export interface TempoDaSubetapaNaTarefa {
  /** `null` = "Sem subetapa" (tempo geral). */
  id: string | null
  titulo: string
  tempoMs: number
}

export interface SessaoNoPeriodo {
  /** Nome da subetapa medida; ausente = tempo geral. */
  subetapa?: { id: string; titulo: string }
  id: string
  inicio: string
  fim?: string
  dataLocal: DataLocal
  duracaoTotalMs: number
  duracaoNoPeriodoMs: number
  isAberta: boolean
}

export interface ResumoTarefaNoTempo {
  /** Chave única que une as cópias da mesma tarefa/item (`tarefaId` ou `cadeiaId`). */
  chave: string
  tipo: 'tarefa' | 'item'
  titulo: string
  nomeGrupo?: string
  categoria?: { id: string; nome: string; cor: string }
  isArquivada: boolean
  tempoTotalMs: number
  diasTrabalhados: DataLocal[]
  sessoes: SessaoNoPeriodo[]
  /** Detalhamento por subetapa; ausente se a tarefa não tem tempo em nenhuma. */
  porSubetapa?: TempoDaSubetapaNaTarefa[]
  /** As subetapas somam mais que a tarefa: rodaram ao mesmo tempo. */
  isSimultaneo?: boolean
}

export interface TempoPorCategoria {
  categoryId: string | null
  nome: string
  cor: string | null
  tempoMs: number
  percentual: number
}

export interface TempoPorDia {
  data: DataLocal
  tempoMs: number
}

export interface ItemGraficoPorTarefa {
  chave: string
  titulo: string
  nomeGrupo?: string
  cor: string | null
  tempoMs: number
  proporcao: number
  isOutras?: boolean
}

export interface CategoriaDaLegenda {
  id: string | null
  nome: string
  cor: string | null
}

export interface DadosGraficoPorTarefa {
  itens: ItemGraficoPorTarefa[]
  categoriasLegenda: CategoriaDaLegenda[]
}

export interface FatiaGraficoPizza {
  id: string | null
  nome: string
  cor: string | null
  tempoMs: number
  tempoBrutoMs: number
  percentual: number
  isOutras?: boolean
}

export interface FatiaComCategoria {
  inicioMs: number
  fimMs: number
  categoryId: string | null
}

export interface MetricasDiaTempoReal {
  data: DataLocal
  primeiroInicioMs?: number
  ultimoFimMs?: number
  primeiroInicio?: string
  ultimoFim?: string
  jornadaMs: number
  pausasMs: number
  tempoAtivoMs: number
  tempoPorCategoriaMs: Map<string | null, number>
}

export interface MetricasJornadaPeriodo {
  jornadaTotalMs: number
  pausasTotalMs: number
  tempoAtivoTotalMs: number
  diasComAtividade: number
  primeiroInicio?: string
  ultimoFim?: string
}

export interface EntradaPizzaCategoria {
  categoryId?: string | null
  id?: string | null
  nome: string
  cor: string | null
  tempoMs?: number
  tempoAtivoMs?: number
  tempoBrutoMs?: number
}

export interface TarefaNaCategoria {
  chave: string
  tipo: 'tarefa' | 'item'
  titulo: string
  nomeGrupo?: string
  isArquivada: boolean
  tempoTotalMs: number
  diasTrabalhados: DataLocal[]
  sessoes: SessaoNoPeriodo[]
  porSubetapa?: TempoDaSubetapaNaTarefa[]
  isSimultaneo?: boolean
}

export interface CategoriaComTarefas {
  id: string | null
  nome: string
  cor: string | null
  tempoTotalMs: number
  tarefas: TarefaNaCategoria[]
}

export interface ResumoLinhaTempo {
  tempoMedioMs: number
  tarefasMedidas: number
  tarefaComMaisTempo?: { titulo: string; tempoMs: number; cor?: string | null }
  tarefaComMenosTempo?: { titulo: string; tempoMs: number; cor?: string | null }
}

export interface RelatorioDeTempo {
  intervalo: { inicio: DataLocal; fim: DataLocal }
  tempoTotalMs: number
  tempoAtivoTotalMs: number
  metricasJornada: MetricasJornadaPeriodo
  tempoMedioMs: number
  tarefasMedidas: number
  tarefaComMaisTempo?: { titulo: string; tempoMs: number; cor?: string | null }
  tarefaComMenosTempo?: { titulo: string; tempoMs: number; cor?: string | null }
  porCategoria: TempoPorCategoria[]
  fatiasPizza: FatiaGraficoPizza[]
  porDia: TempoPorDia[]
  tarefas: ResumoTarefaNoTempo[]
  categoriasComTarefas: CategoriaComTarefas[]
  graficoPorTarefa: DadosGraficoPorTarefa
  diasComTempo: Set<DataLocal>
}

interface AlvoResolvido {
  chave: string
  tipo: 'tarefa' | 'item'
  titulo: string
  nomeGrupo?: string
  categoria?: { id: string; nome: string; cor: string }
  isArquivada: boolean
}

/**
 * Descobre a cadeia (`cadeiaId`) de um item seguindo `origemItemId` caso `cadeiaId` não esteja
 * preenchido na sessão.
 */
function resolverCadeiaDoItem(itemId: string, itemPorId: Map<string, GroupItem>): string {
  const visitados = new Set<string>()
  let atual = itemPorId.get(itemId)
  if (!atual) return itemId
  if (atual.cadeiaId) return atual.cadeiaId
  while (atual.origemItemId && !visitados.has(atual.origemItemId)) {
    visitados.add(atual.id)
    const pai = itemPorId.get(atual.origemItemId)
    if (!pai) break
    if (pai.cadeiaId) return pai.cadeiaId
    atual = pai
  }
  return atual.id
}

function criarResolvedorDeAlvo(dados: DadosDeTempo) {
  const tarefaPorId = new Map(dados.tarefas.map((t) => [t.id, t]))
  const itemPorId = new Map(dados.itens.map((i) => [i.id, i]))
  const cardPorId = new Map(dados.cards.map((c) => [c.id, c]))
  const seriePorId = new Map(dados.series.map((s) => [s.id, s]))
  const categoriaPorId = new Map(dados.categorias.map((c) => [c.id, c]))

  // Agrupa itens por cadeiaId para achar o título mais recente e saber se a cadeia está arquivada.
  const itensPorCadeia = new Map<string, GroupItem[]>()
  for (const item of dados.itens) {
    const cadeiaId = item.cadeiaId || resolverCadeiaDoItem(item.id, itemPorId)
    const lista = itensPorCadeia.get(cadeiaId) ?? []
    lista.push(item)
    itensPorCadeia.set(cadeiaId, lista)
  }

  const resolverCategoria = (idCategoria?: string) => {
    if (!idCategoria) return undefined
    const cat = categoriaPorId.get(idCategoria)
    return cat ? { id: cat.id, nome: cat.nome, cor: cat.cor } : undefined
  }

  return function resolver(sessao: TimeSession): AlvoResolvido {
    const idCandidato = sessao.cadeiaId ?? sessao.itemId ?? sessao.tarefaId ?? sessao.id
    const cadeiaId = sessao.itemId
      ? (sessao.cadeiaId ?? resolverCadeiaDoItem(sessao.itemId, itemPorId))
      : sessao.cadeiaId

    // 1. Se existe tarefa solta com esse id (mesmo que antes tenha sido item tirado do grupo)
    const tarefa = tarefaPorId.get(sessao.tarefaId ?? cadeiaId ?? '')
    if (tarefa) {
      return {
        chave: `tarefa:${tarefa.id}`,
        tipo: 'tarefa',
        titulo: tarefa.titulo,
        categoria: resolverCategoria(tarefa.categoryId ?? sessao.categoryId),
        isArquivada: tarefa.status === 'arquivada',
      }
    }

    // 2. Se é item de grupo (ou tarefa que foi colocada num grupo mantendo o id)
    const chaveCadeia = cadeiaId ?? sessao.tarefaId ?? idCandidato
    const itensDaCadeia = itensPorCadeia.get(chaveCadeia) ?? []
    const itemDireto = sessao.itemId ? itemPorId.get(sessao.itemId) : undefined
    const todosOsItens = itensDaCadeia.length > 0 ? itensDaCadeia : itemDireto ? [itemDireto] : []

    if (todosOsItens.length > 0) {
      // Escolhe o exemplar mais recente pelo dia do card (e depois por atualizadoEm)
      const ordenado = [...todosOsItens].sort((a, b) => {
        const dataA = cardPorId.get(a.cardId)?.data ?? ''
        const dataB = cardPorId.get(b.cardId)?.data ?? ''
        return dataB.localeCompare(dataA) || b.atualizadoEm.localeCompare(a.atualizadoEm)
      })
      const representante = ordenado.find((i) => i.status !== 'transferido') ?? ordenado[0]
      const card = cardPorId.get(representante.cardId)
      const serie = seriePorId.get(card?.seriesId ?? sessao.grupoId ?? '')
      const naoTransferidos = todosOsItens.filter((i) => i.status !== 'transferido')
      const isArquivada =
        naoTransferidos.length > 0 &&
        naoTransferidos.every(
          (i) => i.status === 'arquivado' || cardPorId.get(i.cardId)?.arquivado === true,
        )

      return {
        chave: `item:${chaveCadeia}`,
        tipo: 'item',
        titulo: representante.titulo,
        ...(serie ? { nomeGrupo: serie.titulo } : {}),
        categoria: resolverCategoria(serie?.categoryId ?? sessao.categoryId),
        isArquivada,
      }
    }

    // 3. Fallback caso o registro tenha sido apagado fora do fluxo normal
    const serieFallback = sessao.grupoId ? seriePorId.get(sessao.grupoId) : undefined
    return {
      chave: sessao.itemId || sessao.cadeiaId ? `item:${chaveCadeia}` : `tarefa:${idCandidato}`,
      tipo: sessao.itemId || sessao.cadeiaId ? 'item' : 'tarefa',
      titulo: 'Tarefa removida',
      ...(serieFallback ? { nomeGrupo: serieFallback.titulo } : {}),
      categoria: resolverCategoria(serieFallback?.categoryId ?? sessao.categoryId),
      isArquivada: false,
    }
  }
}

/** Uma subetapa por identidade (entre as cópias, a mexida por último dá o nome). */
function mapearSubetapas(subetapas: Subtask[]) {
  return new Map(
    [...subetapas]
      .sort((a, b) => a.atualizadoEm.localeCompare(b.atualizadoEm))
      .map((subetapa) => [identidadeDaSubetapa(subetapa), subetapa]),
  )
}

/** Tempo de cada subetapa na ordem delas, com "Sem subetapa" por último. */
function detalharPorSubetapa(
  sessoes: SessaoNoPeriodo[],
  subetapas: Map<string, Subtask>,
  tempoDaTarefaMs: number,
): { porSubetapa?: TempoDaSubetapaNaTarefa[]; isSimultaneo?: boolean } {
  if (!sessoes.some((sessao) => sessao.subetapa)) return {}
  const linhas = new Map<string | null, TempoDaSubetapaNaTarefa>()
  for (const sessao of sessoes) {
    const id = sessao.subetapa?.id ?? null
    const linha = linhas.get(id) ?? {
      id,
      titulo: sessao.subetapa?.titulo ?? 'Sem subetapa',
      tempoMs: 0,
    }
    linha.tempoMs += sessao.duracaoNoPeriodoMs
    linhas.set(id, linha)
  }
  const ordemDe = (id: string | null) =>
    id === null ? Number.POSITIVE_INFINITY : (subetapas.get(id)?.ordem ?? 0)
  const soma = [...linhas.values()].reduce((total, linha) => total + linha.tempoMs, 0)
  return {
    porSubetapa: [...linhas.values()].sort((a, b) => ordemDe(a.id) - ordemDe(b.id)),
    // Folga de 1 s para arredondamento.
    ...(soma - tempoDaTarefaMs >= 1000 ? { isSimultaneo: true } : {}),
  }
}

/**
 * Calcula a jornada, pausas, tempo ativo e atribuição por categoria em um dia específico.
 * - Jornada: do primeiro início ao último fim do dia.
 * - Pausas: trechos sem nenhuma sessão ligada entre o primeiro início e o último fim.
 * - Tempo ativo: jornada - pausas (união de todas as sessões).
 * - Categorias simultâneas: cada trecho elementar com N categorias distintas ativas é dividido por N.
 * - Tarefas da mesma categoria contam como 1 categoria no instante (união por categoria).
 */
export function calcularTempoRealDoDia(fatiasDoDia: FatiaComCategoria[]): MetricasDiaTempoReal {
  if (fatiasDoDia.length === 0) {
    return {
      data: '' as DataLocal,
      jornadaMs: 0,
      pausasMs: 0,
      tempoAtivoMs: 0,
      tempoPorCategoriaMs: new Map(),
    }
  }

  let primeiroInicioMs = Infinity
  let ultimoFimMs = -Infinity

  for (const f of fatiasDoDia) {
    if (f.inicioMs < primeiroInicioMs) primeiroInicioMs = f.inicioMs
    if (f.fimMs > ultimoFimMs) ultimoFimMs = f.fimMs
  }

  if (ultimoFimMs <= primeiroInicioMs) {
    return {
      data: '' as DataLocal,
      jornadaMs: 0,
      pausasMs: 0,
      tempoAtivoMs: 0,
      tempoPorCategoriaMs: new Map(),
    }
  }

  const jornadaMs = ultimoFimMs - primeiroInicioMs
  const pontosSet = new Set<number>()
  for (const f of fatiasDoDia) {
    pontosSet.add(f.inicioMs)
    pontosSet.add(f.fimMs)
  }
  const pontos = Array.from(pontosSet).sort((a, b) => a - b)

  let tempoAtivoMs = 0
  let pausasMs = 0
  const tempoPorCategoriaMs = new Map<string | null, number>()

  for (let i = 0; i < pontos.length - 1; i += 1) {
    const tInicio = pontos[i]
    const tFim = pontos[i + 1]
    const delta = tFim - tInicio
    if (delta <= 0) continue

    const catsAtivas = new Set<string | null>()
    for (const f of fatiasDoDia) {
      if (f.inicioMs <= tInicio && f.fimMs >= tFim) {
        catsAtivas.add(f.categoryId)
      }
    }

    if (catsAtivas.size === 0) {
      pausasMs += delta
    } else {
      tempoAtivoMs += delta
      const parcela = delta / catsAtivas.size
      for (const catId of catsAtivas) {
        tempoPorCategoriaMs.set(catId, (tempoPorCategoriaMs.get(catId) ?? 0) + parcela)
      }
    }
  }

  const primeiroInicio = format(new Date(primeiroInicioMs), 'HH:mm')
  const ultimoFim = format(new Date(ultimoFimMs), 'HH:mm')

  return {
    data: '' as DataLocal,
    primeiroInicioMs,
    ultimoFimMs,
    primeiroInicio,
    ultimoFim,
    jornadaMs,
    pausasMs,
    tempoAtivoMs,
    tempoPorCategoriaMs,
  }
}

/**
 * Agrupa fatias por dia e soma as métricas de tempo real do período:
 * soma dia a dia (jornadas somadas, a noite entre dois dias NÃO conta como pausa).
 */
export function calcularTempoRealDoPeriodo(
  fatiasComData: Array<FatiaComCategoria & { data: DataLocal }>,
  isVisaoDeUmDia = false,
): {
  metricasJornada: MetricasJornadaPeriodo
  tempoPorCategoriaMs: Map<string | null, number>
} {
  const fatiasPorDia = new Map<DataLocal, FatiaComCategoria[]>()
  for (const f of fatiasComData) {
    const lista = fatiasPorDia.get(f.data) ?? []
    lista.push(f)
    fatiasPorDia.set(f.data, lista)
  }

  let jornadaTotalMs = 0
  let pausasTotalMs = 0
  let tempoAtivoTotalMs = 0
  let diasComAtividade = 0
  let primeiroInicioDia: string | undefined
  let ultimoFimDia: string | undefined
  const tempoPorCategoriaMs = new Map<string | null, number>()

  const diasOrdenados = [...fatiasPorDia.keys()].sort()
  for (const dia of diasOrdenados) {
    const fatiasDoDia = fatiasPorDia.get(dia) ?? []
    if (fatiasDoDia.length === 0) continue
    const metrica = calcularTempoRealDoDia(fatiasDoDia)
    if (metrica.jornadaMs > 0 || metrica.tempoAtivoMs > 0) {
      jornadaTotalMs += metrica.jornadaMs
      pausasTotalMs += metrica.pausasMs
      tempoAtivoTotalMs += metrica.tempoAtivoMs
      diasComAtividade += 1
      if (diasOrdenados.length === 1 || isVisaoDeUmDia) {
        primeiroInicioDia = metrica.primeiroInicio
        ultimoFimDia = metrica.ultimoFim
      }
      for (const [catId, parcela] of metrica.tempoPorCategoriaMs.entries()) {
        tempoPorCategoriaMs.set(catId, (tempoPorCategoriaMs.get(catId) ?? 0) + parcela)
      }
    }
  }

  return {
    metricasJornada: {
      jornadaTotalMs,
      pausasTotalMs,
      tempoAtivoTotalMs,
      diasComAtividade,
      primeiroInicio: primeiroInicioDia,
      ultimoFim: ultimoFimDia,
    },
    tempoPorCategoriaMs,
  }
}

/**
 * Monta todos os números, gráficos e a lista de tarefas da seção "Tempo nas tarefas" para o
 * período escolhido. Sessões que atravessam o período ou a meia-noite contam só a fatia dentro
 * de cada dia do período.
 */
export function montarRelatorioDeTempo(
  dados: DadosDeTempo,
  periodo: PeriodoDeDados,
  hoje: DataLocal,
  agoraIso: string = new Date().toISOString(),
): RelatorioDeTempo {
  const diasDoPeriodo = resolverDiasDoPeriodo(periodo, hoje)
  const setDias = new Set(diasDoPeriodo)
  const intervalos = agruparDiasEmIntervalos(diasDoPeriodo)
  const limitesIntervalos = intervalos.map((inv) => limitesDoIntervaloLocal(inv.inicio, inv.fim))

  const minDia = diasDoPeriodo.length > 0 ? diasDoPeriodo[0] : hoje
  const maxDia = diasDoPeriodo.length > 0 ? diasDoPeriodo[diasDoPeriodo.length - 1] : hoje
  const intervaloCompat = { inicio: minDia, fim: maxDia }

  const resolverAlvo = criarResolvedorDeAlvo(dados)
  const subetapaPorChave = mapearSubetapas(dados.subetapas ?? [])

  const mapaTarefas = new Map<
    string,
    {
      alvo: AlvoResolvido
      tempoTotalMs: number
      dias: Set<DataLocal>
      sessoes: SessaoNoPeriodo[]
    }
  >()
  const mapaCategorias = new Map<
    string | null,
    { categoryId: string | null; nome: string; cor: string | null; tempoMs: number }
  >()
  const mapaDias = new Map<DataLocal, number>()
  for (const dia of diasDoPeriodo) {
    mapaDias.set(dia, 0)
  }

  let tempoTotalMs = 0
  const fatiasPorDia = new Map<DataLocal, FatiaComCategoria[]>()

  const duracaoNoPeriodo = (sessao: TimeSession) =>
    limitesIntervalos.reduce(
      (soma, lim) =>
        soma + (cortarSessaoNoIntervalo(sessao, lim.inicioMs, lim.fimMs, agoraIso)?.duracaoMs ?? 0),
      0,
    )
  // Fatia por dia local e filtra só os dias pertencentes ao conjunto
  const fatiasNoPeriodo = (sessao: TimeSession) =>
    fatiarSessaoPorDiaLocal(sessao, agoraIso).filter((f) => setDias.has(f.data) && f.duracaoMs > 0)

  // 1ª passada: as sessões de cada tarefa/item, como foram gravadas.
  const brutasPorAlvo = new Map<string, TimeSession[]>()
  for (const sessao of dados.sessoes) {
    const duracaoSessaoNoPeriodo = duracaoNoPeriodo(sessao)
    if (duracaoSessaoNoPeriodo <= 0) continue
    const fatias = fatiasNoPeriodo(sessao)
    if (fatias.length === 0) continue

    const alvo = resolverAlvo(sessao)
    let entrada = mapaTarefas.get(alvo.chave)
    if (!entrada) {
      entrada = { alvo, tempoTotalMs: 0, dias: new Set(), sessoes: [] }
      mapaTarefas.set(alvo.chave, entrada)
    }
    brutasPorAlvo.set(alvo.chave, [...(brutasPorAlvo.get(alvo.chave) ?? []), sessao])
    const subetapa = sessao.subetapaId ? subetapaPorChave.get(sessao.subetapaId) : undefined
    entrada.sessoes.push({
      ...(subetapa ? { subetapa: { id: sessao.subetapaId!, titulo: subetapa.titulo } } : {}),
      id: sessao.id,
      inicio: sessao.inicio,
      fim: sessao.fim,
      dataLocal: fatias[0].data,
      duracaoTotalMs: duracaoDaSessaoMs(sessao, agoraIso),
      duracaoNoPeriodoMs: duracaoSessaoNoPeriodo,
      isAberta: sessao.fim === undefined,
    })
  }

  // 2ª passada: as somas usam o tempo real de cada tarefa (subetapas simultâneas contam uma vez).
  for (const [chaveAlvo, entrada] of mapaTarefas) {
    const chaveCat = entrada.alvo.categoria?.id ?? null
    const atualCat = mapaCategorias.get(chaveCat) ?? {
      categoryId: chaveCat,
      nome: entrada.alvo.categoria?.nome ?? 'Sem categoria',
      cor: entrada.alvo.categoria?.cor ?? null,
      tempoMs: 0,
    }
    mapaCategorias.set(chaveCat, atualCat)

    for (const trecho of unirSobrepostas(brutasPorAlvo.get(chaveAlvo) ?? [], agoraIso)) {
      const duracao = duracaoNoPeriodo(trecho)
      tempoTotalMs += duracao
      atualCat.tempoMs += duracao
      entrada.tempoTotalMs += duracao
      for (const fatia of fatiasNoPeriodo(trecho)) {
        entrada.dias.add(fatia.data)
        mapaDias.set(fatia.data, (mapaDias.get(fatia.data) ?? 0) + fatia.duracaoMs)
        // Fatias para o cálculo do tempo real
        const lista = fatiasPorDia.get(fatia.data) ?? []
        lista.push({ inicioMs: fatia.inicioMs, fimMs: fatia.fimMs, categoryId: chaveCat })
        fatiasPorDia.set(fatia.data, lista)
      }
    }
  }

  const tarefas: ResumoTarefaNoTempo[] = [...mapaTarefas.values()]
    .map(({ alvo, tempoTotalMs: totalTarefa, dias, sessoes }) => ({
      chave: alvo.chave,
      tipo: alvo.tipo,
      titulo: alvo.titulo,
      ...(alvo.nomeGrupo ? { nomeGrupo: alvo.nomeGrupo } : {}),
      ...(alvo.categoria ? { categoria: alvo.categoria } : {}),
      isArquivada: alvo.isArquivada,
      tempoTotalMs: totalTarefa,
      diasTrabalhados: [...dias].sort(),
      sessoes: [...sessoes].sort((a, b) => b.inicio.localeCompare(a.inicio)),
      ...detalharPorSubetapa(sessoes, subetapaPorChave, totalTarefa),
    }))
    .sort((a, b) => b.tempoTotalMs - a.tempoTotalMs || a.titulo.localeCompare(b.titulo, 'pt-BR'))

  const porCategoria: TempoPorCategoria[] = [...mapaCategorias.values()]
    .sort((a, b) => b.tempoMs - a.tempoMs || a.nome.localeCompare(b.nome, 'pt-BR'))
    .map((cat) => ({
      ...cat,
      percentual: tempoTotalMs > 0 ? (cat.tempoMs / tempoTotalMs) * 100 : 0,
    }))

  const porDia: TempoPorDia[] = [...mapaDias.entries()].map(([data, tempoMs]) => ({
    data,
    tempoMs,
  }))

  const isVisaoDeUmDia = diasDoPeriodo.length === 1
  const modoTop5 = !isVisaoDeUmDia
  const graficoPorTarefa = modoTop5
    ? montarGraficoPorTarefa(tarefas, 5, false)
    : montarGraficoPorTarefa(tarefas, 8, true)

  const fatiasComData: Array<FatiaComCategoria & { data: DataLocal }> = []
  for (const [dia, lista] of fatiasPorDia.entries()) {
    for (const f of lista) {
      fatiasComData.push({ ...f, data: dia })
    }
  }

  const { metricasJornada, tempoPorCategoriaMs: tempoAtivoPorCategoria } =
    calcularTempoRealDoPeriodo(fatiasComData, isVisaoDeUmDia)

  const listaParaPizza: EntradaPizzaCategoria[] = []
  for (const [catId, tempoAtivo] of tempoAtivoPorCategoria.entries()) {
    const catInfo = mapaCategorias.get(catId)
    listaParaPizza.push({
      id: catId,
      nome: catInfo?.nome ?? 'Sem categoria',
      cor: catInfo?.cor ?? null,
      tempoAtivoMs: tempoAtivo,
      tempoBrutoMs: catInfo?.tempoMs ?? tempoAtivo,
    })
  }

  const fatiasPizza = montarPizzaPorCategoria(listaParaPizza, metricasJornada.tempoAtivoTotalMs)
  const categoriasComTarefas = agruparTarefasPorCategoria(tarefas)
  const resumo = calcularResumoTempo(tarefas, tempoTotalMs)
  const diasComTempo = listarDiasComTempo(dados.sessoes, agoraIso)

  return {
    intervalo: intervaloCompat,
    tempoTotalMs,
    tempoAtivoTotalMs: metricasJornada.tempoAtivoTotalMs,
    metricasJornada,
    tempoMedioMs: resumo.tempoMedioMs,
    tarefasMedidas: resumo.tarefasMedidas,
    tarefaComMaisTempo: resumo.tarefaComMaisTempo,
    tarefaComMenosTempo: resumo.tarefaComMenosTempo,
    porCategoria,
    fatiasPizza,
    porDia,
    tarefas,
    categoriasComTarefas,
    graficoPorTarefa,
    diasComTempo,
  }
}

/**
 * Prepara os dados para o gráfico "Por tarefa":
 * - Ordenadas do maior para o menor tempo no período
 * - Comprimento proporcional à tarefa com mais tempo (100% para a maior)
 * - Até 8 tarefas no gráfico; acima disso, agrupa o excedente na linha "+N outras" (cor neutra)
 * - Em modo Top 5 (Semana/Mês), limita a 5 sem "+N outras"
 * - Extrai a legenda compacta das categorias únicas presentes nas tarefas do período
 */
export function montarGraficoPorTarefa(
  tarefas: ResumoTarefaNoTempo[],
  limiteTarefas = 8,
  permitirOutras = true,
): DadosGraficoPorTarefa {
  const tarefasValidas = [...tarefas]
    .filter((t) => t.tempoTotalMs > 0)
    .sort((a, b) => b.tempoTotalMs - a.tempoTotalMs || a.titulo.localeCompare(b.titulo, 'pt-BR'))

  if (tarefasValidas.length === 0) {
    return { itens: [], categoriasLegenda: [] }
  }

  const maiorTempoMs = tarefasValidas[0].tempoTotalMs

  const mapaCategorias = new Map<string, CategoriaDaLegenda>()
  for (const tarefa of tarefasValidas) {
    const chave = tarefa.categoria?.id ?? 'sem-categoria'
    if (!mapaCategorias.has(chave)) {
      mapaCategorias.set(chave, {
        id: tarefa.categoria?.id ?? null,
        nome: tarefa.categoria?.nome ?? 'Sem categoria',
        cor: tarefa.categoria?.cor ?? null,
      })
    }
  }
  const categoriasLegenda = [...mapaCategorias.values()]

  const principais = tarefasValidas.slice(0, limiteTarefas)
  const excedentes = tarefasValidas.slice(limiteTarefas)

  const itens: ItemGraficoPorTarefa[] = principais.map((t) => ({
    chave: t.chave,
    titulo: t.titulo,
    ...(t.nomeGrupo ? { nomeGrupo: t.nomeGrupo } : {}),
    cor: t.categoria?.cor ?? null,
    tempoMs: t.tempoTotalMs,
    proporcao: maiorTempoMs > 0 ? Math.round((t.tempoTotalMs / maiorTempoMs) * 100) : 0,
  }))

  if (permitirOutras && excedentes.length > 0) {
    const tempoOutrasMs = excedentes.reduce((soma, t) => soma + t.tempoTotalMs, 0)
    itens.push({
      chave: 'outras',
      titulo: `+${excedentes.length} outras`,
      cor: null,
      tempoMs: tempoOutrasMs,
      proporcao: maiorTempoMs > 0 ? Math.round((tempoOutrasMs / maiorTempoMs) * 100) : 0,
      isOutras: true,
    })
  }

  return { itens, categoriasLegenda }
}

/**
 * Calcula o resumo da linha de métricas de tempo:
 * - Tempo médio por tarefa: soma / quantidade de tarefas
 * - Tarefas realizadas: quantidade de tarefas/itens com tempo medido no período
 * - Mais tempo: tarefa com maior tempo no período
 * - Menos tempo: tarefa com menor tempo no período, ignorando sessões abaixo de 1 min
 */
export function calcularResumoTempo(
  tarefas: ResumoTarefaNoTempo[],
  tempoTotalMs: number,
): ResumoLinhaTempo {
  const tarefasMedidas = tarefas.length
  const tempoMedioMs = tarefasMedidas > 0 ? Math.round(tempoTotalMs / tarefasMedidas) : 0

  const tarefaComMaisTempo = tarefas[0]
    ? {
        titulo: tarefas[0].titulo,
        tempoMs: tarefas[0].tempoTotalMs,
        cor: tarefas[0].categoria?.cor ?? null,
      }
    : undefined

  // "Ignorar sessões abaixo de 1 min para não aparecer '<1 min' como menor."
  const candidatasMenor: { titulo: string; tempoMs: number; cor: string | null }[] = []

  for (const tarefa of tarefas) {
    const sessoesValidas = tarefa.sessoes.filter((s) => s.duracaoNoPeriodoMs >= 60_000)
    if (sessoesValidas.length > 0) {
      const tempoValidoMs = Math.min(
        tarefa.tempoTotalMs,
        sessoesValidas.reduce((acc, s) => acc + s.duracaoNoPeriodoMs, 0),
      )
      if (tempoValidoMs >= 60_000) {
        candidatasMenor.push({
          titulo: tarefa.titulo,
          tempoMs: tempoValidoMs,
          cor: tarefa.categoria?.cor ?? null,
        })
      }
    }
  }

  candidatasMenor.sort((a, b) => a.tempoMs - b.tempoMs || a.titulo.localeCompare(b.titulo, 'pt-BR'))

  const tarefaComMenosTempo = candidatasMenor[0]

  return {
    tempoMedioMs,
    tarefasMedidas,
    tarefaComMaisTempo,
    tarefaComMenosTempo,
  }
}

/**
 * Prepara fatias para o gráfico de pizza / rosca por categoria:
 * - Fatias ordenadas da maior para a menor
 * - Baseadas no tempo ativo real (ou tempo total em chamadas legadas)
 * - Preserva o tempo bruto somando as tarefas para o tooltip
 * - Mais de 6 categorias: top 5 mantidas e o resto vira fatia "Outras"
 */
export function montarPizzaPorCategoria(
  categorias: EntradaPizzaCategoria[],
  tempoAtivoTotalMs: number,
): FatiaGraficoPizza[] {
  const normalizadas = categorias.map((c) => {
    const id = c.id !== undefined ? c.id : (c.categoryId ?? null)
    const tempoAtivo = c.tempoAtivoMs !== undefined ? c.tempoAtivoMs : (c.tempoMs ?? 0)
    const tempoBruto = c.tempoBrutoMs !== undefined ? c.tempoBrutoMs : (c.tempoMs ?? 0)
    return {
      id,
      nome: c.nome,
      cor: c.cor,
      tempoMs: tempoAtivo,
      tempoBrutoMs: tempoBruto,
    }
  })

  const validas = normalizadas
    .filter((c) => c.tempoMs > 0)
    .sort((a, b) => b.tempoMs - a.tempoMs || a.nome.localeCompare(b.nome, 'pt-BR'))

  if (validas.length === 0 || tempoAtivoTotalMs <= 0) return []

  if (validas.length <= 6) {
    return validas.map((c) => ({
      id: c.id,
      nome: c.nome,
      cor: c.cor,
      tempoMs: c.tempoMs,
      tempoBrutoMs: c.tempoBrutoMs,
      percentual: (c.tempoMs / tempoAtivoTotalMs) * 100,
    }))
  }

  const top5 = validas.slice(0, 5)
  const excedentes = validas.slice(5)
  const somaExcedenteMs = excedentes.reduce((acc, c) => acc + c.tempoMs, 0)
  const somaExcedenteBrutoMs = excedentes.reduce((acc, c) => acc + c.tempoBrutoMs, 0)

  const resultado: FatiaGraficoPizza[] = top5.map((c) => ({
    id: c.id,
    nome: c.nome,
    cor: c.cor,
    tempoMs: c.tempoMs,
    tempoBrutoMs: c.tempoBrutoMs,
    percentual: (c.tempoMs / tempoAtivoTotalMs) * 100,
  }))

  if (somaExcedenteMs > 0) {
    resultado.push({
      id: 'outras',
      nome: 'Outras',
      cor: null,
      tempoMs: somaExcedenteMs,
      tempoBrutoMs: somaExcedenteBrutoMs,
      percentual: (somaExcedenteMs / tempoAtivoTotalMs) * 100,
      isOutras: true,
    })
  }

  return resultado
}

/**
 * Agrupa as tarefas medidas por categoria:
 * - Cada categoria tem seu tempo total e tarefas
 * - Tarefas dentro de cada categoria ordenadas da maior para a menor
 * - Sessões dentro de cada tarefa ordenadas da mais recente para a mais antiga
 * - Categorias ordenadas do maior tempo para o menor (com "Sem categoria" por último se empatar)
 */
export function agruparTarefasPorCategoria(tarefas: ResumoTarefaNoTempo[]): CategoriaComTarefas[] {
  const mapa = new Map<string | null, CategoriaComTarefas>()

  for (const t of tarefas) {
    const id = t.categoria?.id ?? null
    const nome = t.categoria?.nome ?? 'Sem categoria'
    const cor = t.categoria?.cor ?? null

    let cat = mapa.get(id)
    if (!cat) {
      cat = { id, nome, cor, tempoTotalMs: 0, tarefas: [] }
      mapa.set(id, cat)
    }

    cat.tempoTotalMs += t.tempoTotalMs
    cat.tarefas.push({
      chave: t.chave,
      tipo: t.tipo,
      titulo: t.titulo,
      ...(t.nomeGrupo ? { nomeGrupo: t.nomeGrupo } : {}),
      isArquivada: t.isArquivada,
      tempoTotalMs: t.tempoTotalMs,
      diasTrabalhados: t.diasTrabalhados,
      sessoes: [...t.sessoes].sort((a, b) => b.inicio.localeCompare(a.inicio)),
      ...(t.porSubetapa ? { porSubetapa: t.porSubetapa } : {}),
      ...(t.isSimultaneo ? { isSimultaneo: true } : {}),
    })
  }

  for (const cat of mapa.values()) {
    cat.tarefas.sort(
      (a, b) => b.tempoTotalMs - a.tempoTotalMs || a.titulo.localeCompare(b.titulo, 'pt-BR'),
    )
  }

  return [...mapa.values()].sort((a, b) => {
    if (b.tempoTotalMs !== a.tempoTotalMs) {
      return b.tempoTotalMs - a.tempoTotalMs
    }
    // "Sem categoria" sempre por último se empatar
    if (a.id === null && b.id !== null) return 1
    if (a.id !== null && b.id === null) return -1
    return a.nome.localeCompare(b.nome, 'pt-BR')
  })
}

/**
 * Filtra a árvore de categorias por busca:
 * Se o nome da categoria bater, inclui todas as tarefas da categoria.
 * Se apenas a tarefa/grupo bater, inclui apenas as tarefas correspondentes na categoria.
 */
export function filtrarCategoriasDeTempo(
  categorias: CategoriaComTarefas[],
  busca: string,
): CategoriaComTarefas[] {
  const termo = normalizar(busca.trim())
  if (!termo) return categorias

  const resultado: CategoriaComTarefas[] = []

  for (const cat of categorias) {
    const catBate = normalizar(cat.nome).includes(termo)
    const tarefasFiltradas = cat.tarefas.filter(
      (t) =>
        catBate ||
        normalizar(t.titulo).includes(termo) ||
        (t.nomeGrupo && normalizar(t.nomeGrupo).includes(termo)),
    )

    if (tarefasFiltradas.length > 0) {
      resultado.push({
        ...cat,
        tarefas: tarefasFiltradas,
      })
    }
  }

  return resultado
}

/** Extrai todos os dias locais que contêm sessões medidas com tempo > 0. */
export function listarDiasComTempo(
  sessoes: Pick<TimeSession, 'inicio' | 'fim'>[],
  agoraIso: string = new Date().toISOString(),
): Set<DataLocal> {
  const dias = new Set<DataLocal>()
  for (const sessao of sessoes) {
    const fatias = fatiarSessaoPorDiaLocal(sessao, agoraIso)
    for (const fatia of fatias) {
      if (fatia.duracaoMs > 0) {
        dias.add(fatia.data)
      }
    }
  }
  return dias
}

/** Filtra a lista de tarefas medidas por título, nome do grupo ou nome da categoria. */
export function filtrarTarefasDeTempo(
  tarefas: ResumoTarefaNoTempo[],
  busca: string,
): ResumoTarefaNoTempo[] {
  const termo = normalizar(busca)
  if (!termo) return tarefas
  return tarefas.filter((tarefa) => {
    const campos = [
      tarefa.titulo,
      tarefa.nomeGrupo ?? '',
      tarefa.categoria?.nome ?? 'Sem categoria',
    ]
    return campos.some((campo) => normalizar(campo).includes(termo))
  })
}

/** Soma todo o tempo gasto numa tarefa solta ou item de grupo (em todos os dias da cadeia). */
export function somarTempoDoAlvo(
  sessoes: TimeSession[],
  alvo: { tipo: 'tarefa'; id: string } | { tipo: 'item'; id: string; cadeiaId: string },
  itens: GroupItem[] = [],
  agoraIso: string = new Date().toISOString(),
): number {
  const itemPorId = new Map(itens.map((i) => [i.id, i]))
  const doAlvo = sessoes.filter((sessao) => {
    if (alvo.tipo === 'tarefa') {
      return sessao.tarefaId === alvo.id || sessao.cadeiaId === alvo.id
    }
    const cadeiaDaSessao =
      sessao.cadeiaId ??
      (sessao.itemId ? resolverCadeiaDoItem(sessao.itemId, itemPorId) : sessao.tarefaId)
    return (
      cadeiaDaSessao === alvo.cadeiaId ||
      sessao.itemId === alvo.id ||
      sessao.tarefaId === alvo.cadeiaId
    )
  })
  return tempoDaUniaoMs(doAlvo, agoraIso)
}

/** Tempo real: trechos sobrepostos contam uma vez só. */
function tempoDaUniaoMs(sessoes: TimeSession[], agoraIso: string): number {
  const fatias = sessoes.flatMap((sessao) => {
    const trecho = cortarSessaoNoIntervalo(sessao, -Infinity, Infinity, agoraIso)
    return trecho ? [{ ...trecho, categoryId: null }] : []
  })
  return calcularTempoRealDoDia(fatias).tempoAtivoMs
}

/** Tempo de uma subetapa (`origemId ?? id`), somando os dias anteriores. */
export function somarTempoDaSubetapa(
  sessoes: TimeSession[],
  subetapaId: string,
  agoraIso: string = new Date().toISOString(),
): number {
  return tempoDaUniaoMs(
    sessoes.filter((sessao) => sessao.subetapaId === subetapaId),
    agoraIso,
  )
}

export interface ResumoDasSessoes {
  /** Tempo já fechado de cada subetapa. */
  fechadoPorSubetapa: Map<string, number>
  /** Sessões abertas de cada dono (id da tarefa ou do item): uma por subetapa ligada. */
  abertasPorDono: Map<string, TimeSession[]>
}

/** O que as linhas do Dia precisam saber das sessões. */
export function resumirSessoes(sessoes: TimeSession[]): ResumoDasSessoes {
  const fechadoPorSubetapa = new Map<string, number>()
  const abertasPorDono = new Map<string, TimeSession[]>()
  for (const sessao of sessoes) {
    const dono = sessao.itemId ?? sessao.tarefaId
    if (sessao.fim === undefined) {
      if (dono) abertasPorDono.set(dono, [...(abertasPorDono.get(dono) ?? []), sessao])
    } else if (sessao.subetapaId) {
      fechadoPorSubetapa.set(
        sessao.subetapaId,
        (fechadoPorSubetapa.get(sessao.subetapaId) ?? 0) + duracaoDaSessaoMs(sessao),
      )
    }
  }
  return { fechadoPorSubetapa, abertasPorDono }
}

/**
 * Sessões da MESMA tarefa ligadas ao mesmo tempo (várias subetapas) viram um trecho só, para o
 * tempo dela não contar em dobro. Quem só encosta (troca no mesmo instante) continua separado.
 */
export function unirSobrepostas(
  sessoes: TimeSession[],
  agoraIso: string = new Date().toISOString(),
): TimeSession[] {
  const fimDe = (sessao: TimeSession) => new Date(sessao.fim ?? agoraIso).getTime()
  const unidas: TimeSession[] = []
  for (const sessao of [...sessoes].sort((a, b) => a.inicio.localeCompare(b.inicio))) {
    const ultima = unidas.at(-1)
    if (ultima && new Date(sessao.inicio).getTime() < fimDe(ultima)) {
      if (fimDe(sessao) > fimDe(ultima)) {
        unidas[unidas.length - 1] = { ...ultima, fim: sessao.fim ?? agoraIso }
      }
    } else {
      unidas.push(sessao)
    }
  }
  return unidas
}

export interface AvisoSessaoLonga {
  /** Tarefa + início do andamento: identifica o aviso dispensado. */
  chave: string
  /** Uma das sessões abertas (a mais antiga). */
  sessaoId: string
  titulo: string
  inicio: string
  duracaoMs: number
  tempoTexto: string
  mensagem: string
}

/**
 * Encontra sessões abertas que estão ligadas há 4h ou mais DENTRO de hoje. A sessão que começou
 * num dia anterior não avisa: a virada do dia (`pararAndamentoForaDeHoje`) a fecha sozinha às
 * 23:59:59 do dia em que começou.
 */
export function encontrarSessoesLongas(
  dados: Pick<DadosDeTempo, 'sessoes' | 'tarefas' | 'itens' | 'cards' | 'series' | 'categorias'>,
  agoraIso: string = new Date().toISOString(),
): AvisoSessaoLonga[] {
  const diaHoje = diaLocalDoMomento(agoraIso)
  const resolverAlvo = criarResolvedorDeAlvo(dados)
  const avisos: AvisoSessaoLonga[] = []

  const primeiraAberta = new Map<string, TimeSession>()
  for (const sessao of dados.sessoes) {
    if (sessao.fim !== undefined) continue
    const donoId = sessao.itemId ?? sessao.tarefaId ?? sessao.id
    const atual = primeiraAberta.get(donoId)
    if (!atual || sessao.inicio < atual.inicio) primeiraAberta.set(donoId, sessao)
  }
  const donos = new Map([...dados.tarefas, ...dados.itens].map((dono) => [dono.id, dono]))

  for (const [donoId, sessao] of primeiraAberta) {
    // O mesmo início do "agora · X" da tarefa, que não zera ao parar uma das subetapas.
    const inicio = donos.get(donoId)?.emAndamentoDesde ?? sessao.inicio
    const duracaoMs = duracaoDaSessaoMs({ inicio }, agoraIso)
    const diaInicio = diaLocalDoMomento(inicio)
    const isDeOutroDia = diaInicio !== undefined && diaHoje !== undefined && diaInicio < diaHoje
    if (duracaoMs < LIMITE_SESSAO_LONGA_MS || isDeOutroDia) continue

    const alvo = resolverAlvo(sessao)
    const tempoTexto = formatarDuracaoAviso(duracaoMs)
    avisos.push({
      chave: `${donoId}|${inicio}`,
      sessaoId: sessao.id,
      titulo: alvo.titulo,
      inicio,
      duracaoMs,
      tempoTexto,
      mensagem: `‘${alvo.titulo}’ está em andamento há ${tempoTexto}`,
    })
  }
  return avisos
}

/**
 * Calcula o momento ISO de fim a partir do momento de início da sessão e de um horário `HH:mm`
 * digitado pelo usuário no diálogo "Ajustar…". Se o horário no mesmo dia ficar antes ou igual ao
 * início (ex.: começou às 23:30 e terminou às 00:15), avança para o dia seguinte.
 */
export function calcularFimAjustado(inicioIso: string, horarioHHmm: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(horarioHHmm.trim())
  if (!match) throw new ErroDeValidacao('Informe o horário no formato HH:mm.')
  const horas = Number(match[1])
  const minutos = Number(match[2])
  if (horas < 0 || horas > 23 || minutos < 0 || minutos > 59) {
    throw new ErroDeValidacao('Horário inválido.')
  }
  const inicio = new Date(inicioIso)
  if (Number.isNaN(inicio.getTime())) throw new ErroDeValidacao('Início da sessão inválido.')
  const candidato = new Date(inicio)
  candidato.setHours(horas, minutos, inicio.getSeconds(), inicio.getMilliseconds())
  if (candidato.getTime() <= inicio.getTime()) {
    candidato.setDate(candidato.getDate() + 1)
  }
  return candidato.toISOString()
}

function escaparCampoCsv(valor: string): string {
  if (/[",\r\n]/.test(valor)) {
    return `"${valor.replace(/"/g, '""')}"`
  }
  return valor
}

/**
 * Gera o CSV das sessões que tocam o período escolhido:
 * `data,tarefa,grupo,categoria,início,fim,minutos`
 */
export function gerarCsvDeTempo(
  dados: DadosDeTempo,
  periodo: PeriodoDeDados,
  hoje: DataLocal,
  agoraIso: string = new Date().toISOString(),
): string {
  const diasDoPeriodo = resolverDiasDoPeriodo(periodo, hoje)
  const setDias = new Set(diasDoPeriodo)
  const intervalos = agruparDiasEmIntervalos(diasDoPeriodo)
  const limitesIntervalos = intervalos.map((inv) => limitesDoIntervaloLocal(inv.inicio, inv.fim))
  const resolverAlvo = criarResolvedorDeAlvo(dados)

  const sessoesNoPeriodo: Array<{
    sessao: TimeSession
    corte: TrechoDeSessao
    dataLocal: DataLocal
  }> = []

  const porAlvo = new Map<string, TimeSession[]>()
  for (const sessao of dados.sessoes) {
    const { chave } = resolverAlvo(sessao)
    porAlvo.set(chave, [...(porAlvo.get(chave) ?? []), sessao])
  }

  for (const sessao of [...porAlvo.values()].flatMap((lista) => unirSobrepostas(lista, agoraIso))) {
    let duracaoTotal = 0
    let primeiroCorte: TrechoDeSessao | null = null

    for (const lim of limitesIntervalos) {
      const corte = cortarSessaoNoIntervalo(sessao, lim.inicioMs, lim.fimMs, agoraIso)
      if (corte && corte.duracaoMs > 0) {
        duracaoTotal += corte.duracaoMs
        if (!primeiroCorte) primeiroCorte = corte
      }
    }

    if (duracaoTotal > 0 && primeiroCorte) {
      const fatias = fatiarSessaoPorDiaLocal(sessao, agoraIso).filter((f) => setDias.has(f.data))
      const dataLocal =
        fatias.length > 0
          ? fatias[0].data
          : (diaLocalDoMomento(new Date(primeiroCorte.inicioMs).toISOString()) ?? hoje)
      sessoesNoPeriodo.push({
        sessao,
        corte: {
          inicioMs: primeiroCorte.inicioMs,
          fimMs: primeiroCorte.inicioMs + duracaoTotal,
          duracaoMs: duracaoTotal,
        },
        dataLocal,
      })
    }
  }

  sessoesNoPeriodo.sort((a, b) => a.sessao.inicio.localeCompare(b.sessao.inicio))

  const linhas = ['data,tarefa,grupo,categoria,início,fim,minutos']
  for (const { sessao, corte, dataLocal } of sessoesNoPeriodo) {
    const alvo = resolverAlvo(sessao)
    const inicioData = new Date(corte.inicioMs)
    const fimData = new Date(corte.fimMs)
    const data = dataLocal
    const inicioHora = format(inicioData, 'HH:mm')
    const fimHora = format(fimData, 'HH:mm')
    const minutos = String(Math.max(1, Math.round(corte.duracaoMs / 60_000)))
    const campos = [
      data,
      alvo.titulo,
      alvo.nomeGrupo ?? '',
      alvo.categoria?.nome ?? 'Sem categoria',
      inicioHora,
      fimHora,
      minutos,
    ]
    linhas.push(campos.map(escaparCampoCsv).join(','))
  }
  return linhas.join('\n')
}

/* ============================================================================
 * Gravação no banco (Dexie) — chamada nos mesmos pontos que ligam/desligam
 * `emAndamento` para nenhum caminho ficar de fora.
 * ========================================================================== */

/** Abre uma sessão para cada tarefa solta e item de grupo que acabou de entrar em andamento. */
export async function abrirSessoesParaAlvos(
  tarefas: Task[],
  itens: GroupItem[],
  momento: string,
  /** Subetapa que está sendo medida (a chamada é de um dono só). */
  subetapaId?: string,
): Promise<TimeSession[]> {
  if (tarefas.length === 0 && itens.length === 0) return []
  const idsCards = [...new Set(itens.map((i) => i.cardId))]
  const cards = idsCards.length > 0 ? await db.groupCards.bulkGet(idsCards) : []
  const cardPorId = new Map(
    cards.filter((c): c is GroupCard => c !== undefined).map((c) => [c.id, c]),
  )
  const idsSeries = [...new Set([...cardPorId.values()].map((c) => c.seriesId))]
  const series = idsSeries.length > 0 ? await db.groupSeries.bulkGet(idsSeries) : []
  const seriePorId = new Map(
    series.filter((s): s is GroupSeries => s !== undefined).map((s) => [s.id, s]),
  )

  const novas: TimeSession[] = [
    ...tarefas.map((tarefa): TimeSession => ({
      id: crypto.randomUUID(),
      tarefaId: tarefa.id,
      ...(tarefa.categoryId ? { categoryId: tarefa.categoryId } : {}),
      inicio: tarefa.emAndamentoDesde ?? momento,
      criadoEm: momento,
      atualizadoEm: momento,
    })),
    ...itens.map((item): TimeSession => {
      const card = cardPorId.get(item.cardId)
      const serie = card ? seriePorId.get(card.seriesId) : undefined
      return {
        id: crypto.randomUUID(),
        itemId: item.id,
        cadeiaId: item.cadeiaId,
        ...(card ? { grupoId: card.seriesId } : {}),
        ...(serie?.categoryId ? { categoryId: serie.categoryId } : {}),
        inicio: item.emAndamentoDesde ?? momento,
        criadoEm: momento,
        atualizadoEm: momento,
      }
    }),
  ]

  const comSubetapa = subetapaId ? novas.map((sessao) => ({ ...sessao, subetapaId })) : novas
  await db.sessions.bulkAdd(comSubetapa)
  return comSubetapa
}

/**
 * Fecha todas as sessões abertas (`fim === undefined`) pertencentes às tarefas ou itens passados.
 * Devolve o estado das sessões ANTES de fechar (para o Desfazer poder reabri-las).
 */
export async function fecharSessoesAbertasDe(
  alvos: { tarefas?: string[]; itens?: string[]; cadeias?: string[] },
  momento: string,
  /** Fim de cada sessão (ex.: 23:59:59 do dia, na virada); ausente = `momento`. */
  fimDe?: (sessao: TimeSession) => string,
): Promise<TimeSession[]> {
  const setTarefas = new Set(alvos.tarefas ?? [])
  const setItens = new Set(alvos.itens ?? [])
  const setCadeias = new Set(alvos.cadeias ?? [])
  if (setTarefas.size === 0 && setItens.size === 0 && setCadeias.size === 0) return []

  const abertas = await db.sessions
    .filter(
      (s) =>
        s.fim === undefined &&
        ((s.tarefaId !== undefined && setTarefas.has(s.tarefaId)) ||
          (s.itemId !== undefined && setItens.has(s.itemId)) ||
          (s.cadeiaId !== undefined && setCadeias.has(s.cadeiaId))),
    )
    .toArray()

  if (abertas.length === 0) return []
  await db.sessions.bulkPut(
    abertas.map((sessao) => ({
      ...sessao,
      fim: fimDe ? fimDe(sessao) : momento,
      atualizadoEm: momento,
    })),
  )
  return abertas
}

/**
 * Reverte a abertura ou o fechamento de sessões ao acionar "Desfazer":
 * apaga as sessões que tinham sido criadas e reabre (ou regrava) as que tinham sido fechadas.
 */
export async function restaurarSessoes(opcoes: {
  criadas?: string[]
  fechadas?: TimeSession[]
}): Promise<void> {
  if (opcoes.criadas && opcoes.criadas.length > 0) {
    await db.sessions.bulkDelete(opcoes.criadas)
  }
  if (opcoes.fechadas && opcoes.fechadas.length > 0) {
    await db.sessions.bulkPut(opcoes.fechadas)
  }
}

/** Subetapa excluída: o tempo dela continua na tarefa como tempo geral. */
export async function desvincularSessoesDaSubetapa(
  subetapaId: string,
  momento: string,
): Promise<void> {
  await db.sessions
    .filter((sessao) => sessao.subetapaId === subetapaId)
    .modify((sessao) => {
      delete sessao.subetapaId
      sessao.atualizadoEm = momento
    })
}

/** Apaga todas as sessões de uma tarefa solta excluída definitivamente. */
export async function excluirSessoesDaTarefa(tarefaId: string): Promise<void> {
  const ids = await db.sessions
    .filter((s) => s.tarefaId === tarefaId || s.cadeiaId === tarefaId)
    .primaryKeys()
  if (ids.length > 0) await db.sessions.bulkDelete(ids)
}

/**
 * Ao excluir itens de grupo (um item ou um card inteiro): se não sobrou nenhum exemplar da
 * `cadeiaId` no banco, apaga todas as sessões daquela cadeia; se ainda há exemplares em outros
 * dias, apenas fecha eventual sessão aberta do item apagado.
 */
export async function excluirOuFecharSessoesDosItens(
  itensRemovidos: GroupItem[],
  momento: string,
): Promise<void> {
  if (itensRemovidos.length === 0) return
  await fecharSessoesAbertasDe({ itens: itensRemovidos.map((i) => i.id) }, momento)
  const cadeias = [...new Set(itensRemovidos.map((i) => i.cadeiaId))]
  const restantes = await db.groupItems.where('cadeiaId').anyOf(cadeias).toArray()
  const cadeiasVivas = new Set(restantes.map((i) => i.cadeiaId))
  const cadeiasMortas = new Set(cadeias.filter((c) => !cadeiasVivas.has(c)))
  if (cadeiasMortas.size === 0) return

  const idsSessoes = await db.sessions
    .filter(
      (s) =>
        (s.cadeiaId !== undefined && cadeiasMortas.has(s.cadeiaId)) ||
        (s.itemId !== undefined && cadeiasMortas.has(s.itemId)),
    )
    .primaryKeys()
  if (idsSessoes.length > 0) await db.sessions.bulkDelete(idsSessoes)
}

/** Quando uma tarefa solta entra num grupo no mesmo dia (`colocarNoGrupo`), leva as sessões. */
export async function converterSessoesParaItem(
  tarefaId: string,
  card: GroupCard,
  serie: GroupSeries | undefined,
  momento: string,
): Promise<void> {
  const sessoes = await db.sessions.where('tarefaId').equals(tarefaId).toArray()
  if (sessoes.length === 0) return
  await db.sessions.bulkPut(
    sessoes.map(({ tarefaId: _t, ...resto }) => ({
      ...resto,
      itemId: tarefaId,
      cadeiaId: tarefaId,
      grupoId: card.seriesId,
      categoryId: serie?.categoryId,
      atualizadoEm: momento,
    })),
  )
}

/** Quando um item sai do grupo e vira tarefa solta (`tirarDoGrupo`), leva as sessões da cadeia. */
export async function converterSessoesParaTarefa(item: GroupItem, momento: string): Promise<void> {
  const sessoes = await db.sessions
    .filter((s) => s.cadeiaId === item.cadeiaId || s.itemId === item.id)
    .toArray()
  if (sessoes.length === 0) return
  await db.sessions.bulkPut(
    sessoes.map(({ itemId: _i, cadeiaId: _c, grupoId: _g, ...resto }) => ({
      ...resto,
      tarefaId: item.id,
      atualizadoEm: momento,
    })),
  )
}

/** Quando o item muda de grupo no mesmo dia (`passarItemParaCard`), atualiza o grupo/categoria. */
export async function atualizarGrupoDasSessoesDoItem(
  item: GroupItem,
  card: GroupCard,
  serie: GroupSeries | undefined,
  momento: string,
): Promise<void> {
  const sessoes = await db.sessions
    .filter((s) => s.cadeiaId === item.cadeiaId || s.itemId === item.id)
    .toArray()
  if (sessoes.length === 0) return
  await db.sessions.bulkPut(
    sessoes.map((s) => ({
      ...s,
      grupoId: card.seriesId,
      categoryId: serie?.categoryId,
      atualizadoEm: momento,
    })),
  )
}

/** Mantém `categoryId` das sessões sincronizado quando a categoria da tarefa muda. */
export async function atualizarCategoriaDasSessoesDaTarefa(
  tarefaId: string,
  categoryId: string | undefined,
  momento: string,
): Promise<void> {
  await db.sessions.where('tarefaId').equals(tarefaId).modify({ categoryId, atualizadoEm: momento })
}

/** Mantém `categoryId` das sessões sincronizado quando a categoria do grupo muda. */
export async function atualizarCategoriaDasSessoesDoGrupo(
  grupoId: string,
  categoryId: string | undefined,
  momento: string,
): Promise<void> {
  await db.sessions.where('grupoId').equals(grupoId).modify({ categoryId, atualizadoEm: momento })
}

/** Quando uma categoria é excluída ou muda de tipo, as sessões dela ficam "Sem categoria". */
export async function limparCategoriaDasSessoes(
  categoryId: string,
  momento: string,
): Promise<void> {
  await db.sessions
    .where('categoryId')
    .equals(categoryId)
    .modify({ categoryId: undefined, atualizadoEm: momento })
}

/**
 * Edita o início e/ou fim de uma sessão existente.
 * Se a sessão estava aberta e recebeu um `fim`, também desliga `emAndamento` na tarefa/item.
 */
export async function editarSessao(
  id: string,
  mudancas: { inicio: string; fim?: string },
): Promise<void> {
  const inicioMs = new Date(mudancas.inicio).getTime()
  if (Number.isNaN(inicioMs)) throw new ErroDeValidacao('Horário de início inválido.')
  if (mudancas.fim !== undefined) {
    const fimMs = new Date(mudancas.fim).getTime()
    if (Number.isNaN(fimMs)) throw new ErroDeValidacao('Horário de fim inválido.')
    if (fimMs <= inicioMs) {
      throw new ErroDeValidacao('O horário de fim deve ser depois do início.')
    }
  }

  await db.transaction('rw', [db.sessions, db.tasks, db.groupItems], async () => {
    const atual = await db.sessions.get(id)
    if (!atual) return
    const momento = agora()
    const estavaAberta = atual.fim === undefined
    const continuaAberta = mudancas.fim === undefined

    await db.sessions.put({
      ...atual,
      inicio: mudancas.inicio,
      ...(mudancas.fim !== undefined ? { fim: mudancas.fim } : {}),
      atualizadoEm: momento,
    })

    if (estavaAberta && !continuaAberta) {
      await desligarSeNadaAberto(atual, momento)
    } else if (estavaAberta && continuaAberta && mudancas.inicio !== atual.inicio) {
      await acompanharInicio(atual, mudancas.inicio, momento)
    }
  })
}

/** Todas as sessões abertas da tarefa ou do item (uma por subetapa ligada, ou a geral). */
export function listarSessoesAbertasDe(donoId: string): Promise<TimeSession[]> {
  return db.sessions
    .filter((s) => s.fim === undefined && (s.itemId ?? s.tarefaId) === donoId)
    .toArray()
}

/** A tarefa só sai de "em andamento" quando não sobra nenhuma sessão aberta dela. */
async function desligarSeNadaAberto(sessao: TimeSession, momento: string) {
  const donoId = sessao.itemId ?? sessao.tarefaId
  if (!donoId || (await listarSessoesAbertasDe(donoId)).length > 0) return
  await db.tasks.update(donoId, { ...SEM_ANDAMENTO, atualizadoEm: momento })
  await db.groupItems.update(donoId, { ...SEM_ANDAMENTO, atualizadoEm: momento })
}

/** Início de sessão aberta corrigido: o "agora · X" da tarefa acompanha se era ela que o dava. */
async function acompanharInicio(antes: TimeSession, inicio: string, momento: string) {
  const donoId = antes.itemId ?? antes.tarefaId
  if (!donoId) return
  const dono = (await db.tasks.get(donoId)) ?? (await db.groupItems.get(donoId))
  const desde = dono?.emAndamentoDesde
  if (desde && inicio > desde && antes.inicio !== desde) return
  const abertas = await listarSessoesAbertasDe(donoId)
  const emAndamentoDesde = abertas.map((s) => s.inicio).sort()[0] ?? inicio
  await db.tasks.update(donoId, { emAndamentoDesde, atualizadoEm: momento })
  await db.groupItems.update(donoId, { emAndamentoDesde, atualizadoEm: momento })
}

/**
 * Atalho do aviso de sessão longa: define o fim de TODAS as sessões abertas da tarefa e para o
 * andamento. A que começou depois do horário informado fica com duração zero.
 */
export async function ajustarFimDaSessao(id: string, fimIso: string): Promise<void> {
  await db.transaction('rw', [db.sessions, db.tasks, db.groupItems], async () => {
    const sessao = await db.sessions.get(id)
    const donoId = sessao?.itemId ?? sessao?.tarefaId
    if (!sessao || !donoId) return
    const momento = agora()
    const abertas = await listarSessoesAbertasDe(donoId)
    await db.sessions.bulkPut(
      abertas.map((aberta) => ({
        ...aberta,
        fim: fimIso > aberta.inicio ? fimIso : aberta.inicio,
        atualizadoEm: momento,
      })),
    )
    await desligarSeNadaAberto(sessao, momento)
  })
}

/** Exclui uma sessão individual. Se ela estava aberta, também desliga `emAndamento` do alvo. */
export async function excluirSessao(id: string): Promise<void> {
  await db.transaction('rw', [db.sessions, db.tasks, db.groupItems], async () => {
    const sessao = await db.sessions.get(id)
    if (!sessao) return
    const momento = agora()
    await db.sessions.delete(id)
    if (sessao.fim === undefined) await desligarSeNadaAberto(sessao, momento)
  })
}

/** Carrega todas as tabelas necessárias para montar o relatório de tempo. */
export async function carregarDadosDeTempo(): Promise<DadosDeTempo> {
  const [sessoes, tarefas, itens, cards, series, categorias, subetapas] = await Promise.all([
    db.sessions.toArray(),
    db.tasks.toArray(),
    db.groupItems.toArray(),
    db.groupCards.toArray(),
    db.groupSeries.toArray(),
    db.categories.toArray(),
    db.subtasks.toArray(),
  ])
  return { sessoes, tarefas, itens, cards, series, categorias, subetapas }
}
