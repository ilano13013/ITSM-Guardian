/**
 * Statistiques locales de qualité.
 *
 * Seules des données agrégeables et pseudonymisées sont conservées : jamais le
 * contenu des tickets, ni le nom du demandeur, ni le numéro de rappel. La référence
 * du ticket est remplacée par un hachage salé local (pour relier les tentatives).
 *
 * Distinction importante : une escalade bloquée n'est pas une non-conformité
 * définitivement évitée. On distingue les blocages, les corrections constatées
 * (tentative ultérieure autorisée sur le même ticket) et les escalades autorisées.
 */
import type { ActionKey, EvaluationResult, FieldKey, RecommendedType, TicketType } from '@/core/types';
import { KEYS, readList, writeList } from '@/storage/store';

export type Outcome = 'allowed' | 'blocked' | 'observed_would_block' | 'observed_allowed' | 'derogation';

export interface StatEvent {
  ts: string;
  client: string;
  /** Référence de ticket pseudonymisée. */
  ticket: string;
  kind: 'check' | 'attempt' | 'typeCorrection';
  action?: ActionKey;
  outcome?: Outcome;
  selectedType: TicketType | null;
  recommendedType: RecommendedType | null;
  classificationMismatch: boolean;
  category: string;
  subject?: string;
  /** Critères/règles en anomalie (identifiants uniquement). */
  failedRules: string[];
  failedFields: FieldKey[];
  blockerCount: number;
  score: number;
  coverage: number;
  /** Première tentative d'escalade pour ce ticket. */
  firstAttempt?: boolean;
  /** Nombre d'anomalies corrigées depuis la tentative précédente du même ticket. */
  correctedCount?: number;
  demo?: boolean;
}

export function buildEvent(
  base: Pick<StatEvent, 'client' | 'ticket' | 'kind'> & Partial<StatEvent>,
  result: EvaluationResult,
  category: string,
  subject = '',
): StatEvent {
  const failed = result.anomalies.filter((a) => a.severity === 'BLOCKER' || a.status === 'NON_COMPLIANT');
  return {
    ts: new Date().toISOString(),
    selectedType: result.selectedType,
    recommendedType: result.classification?.recommended ?? null,
    classificationMismatch:
      !!result.classification &&
      result.classification.recommended !== 'INDETERMINE' &&
      !!result.selectedType &&
      result.classification.recommended !== result.selectedType,
    category: category.slice(0, 100),
    subject: subject.slice(0, 100),
    failedRules: failed.map((a) => a.ruleId),
    failedFields: [...new Set(failed.map((a) => a.criterion ?? a.field).filter(Boolean) as FieldKey[])],
    blockerCount: result.blockers.length,
    score: result.score,
    coverage: result.coverage,
    ...base,
  };
}

export async function recordEvent(clientId: string, ev: StatEvent, retentionDays: number): Promise<void> {
  const key = KEYS.stats(clientId);
  const list = await readList<StatEvent>(key);
  const cutoff = Date.now() - retentionDays * 86400000;
  const kept = list.filter((e) => Date.parse(e.ts) >= cutoff);
  kept.push(ev);
  await writeList(key, kept.slice(-20000));
}

export async function getEvents(clientId: string): Promise<StatEvent[]> {
  return readList<StatEvent>(KEYS.stats(clientId));
}

/** Dernière tentative enregistrée pour un ticket (pour calculer les corrections). */
export function lastAttempt(events: StatEvent[], ticket: string): StatEvent | undefined {
  for (let i = events.length - 1; i >= 0; i--) if (events[i].ticket === ticket && events[i].kind === 'attempt') return events[i];
  return undefined;
}

export interface StatsFilter {
  from?: string;
  to?: string;
  ticketType?: TicketType | '';
  category?: string;
  subject?: string;
  rule?: string;
  severity?: 'blocked' | 'compliant' | '';
  includeDemo?: boolean;
}

export function filterEvents(events: StatEvent[], f: StatsFilter): StatEvent[] {
  return events.filter((e) => {
    if (!f.includeDemo && e.demo) return false;
    if (f.from && e.ts < f.from) return false;
    if (f.to && e.ts > f.to + 'T23:59:59.999Z') return false;
    if (f.ticketType && e.selectedType !== f.ticketType) return false;
    if (f.category && e.category !== f.category) return false;
    if (f.subject && e.subject !== f.subject) return false;
    if (f.rule && !e.failedRules.includes(f.rule)) return false;
    if (f.severity === 'blocked' && e.blockerCount === 0) return false;
    if (f.severity === 'compliant' && e.blockerCount > 0) return false;
    return true;
  });
}

export interface Kpis {
  ticketsChecked: number;
  attempts: number;
  allowed: number;
  blocked: number;
  observedWouldBlock: number;
  derogations: number;
  firstCheckComplianceRate: number;
  preEscalationComplianceRate: number;
  correctedAnomalies: number;
  classificationMismatches: number;
  typeCorrections: number;
  avgCoverage: number;
  avgScore: number;
  byRule: { id: string; count: number }[];
  byField: { field: FieldKey; count: number }[];
  byType: { type: string; count: number }[];
  byCategory: { category: string; attempts: number; blocked: number }[];
  timeline: { date: string; attempts: number; compliant: number; rate: number }[];
}

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);

export function computeKpis(events: StatEvent[]): Kpis {
  const attempts = events.filter((e) => e.kind === 'attempt');
  const checks = events.filter((e) => e.kind === 'check');
  const tickets = new Set([...checks, ...attempts].map((e) => e.ticket));
  const firsts = attempts.filter((e) => e.firstAttempt);
  const compliant = (e: StatEvent) => e.blockerCount === 0;

  const byRule = new Map<string, number>();
  const byField = new Map<FieldKey, number>();
  for (const e of attempts) {
    for (const r of e.failedRules) byRule.set(r, (byRule.get(r) ?? 0) + 1);
    for (const f of e.failedFields) byField.set(f, (byField.get(f) ?? 0) + 1);
  }
  const byType = new Map<string, number>();
  for (const e of attempts) {
    const t = e.selectedType ?? 'Non détecté';
    byType.set(t, (byType.get(t) ?? 0) + 1);
  }
  const byCat = new Map<string, { attempts: number; blocked: number }>();
  for (const e of attempts) {
    const c = e.category || 'Non renseignée';
    const v = byCat.get(c) ?? { attempts: 0, blocked: 0 };
    v.attempts++;
    if (!compliant(e)) v.blocked++;
    byCat.set(c, v);
  }
  const byDay = new Map<string, { attempts: number; compliant: number }>();
  for (const e of attempts) {
    const d = e.ts.slice(0, 10);
    const v = byDay.get(d) ?? { attempts: 0, compliant: 0 };
    v.attempts++;
    if (compliant(e)) v.compliant++;
    byDay.set(d, v);
  }

  return {
    ticketsChecked: tickets.size,
    attempts: attempts.length,
    allowed: attempts.filter((e) => e.outcome === 'allowed' || e.outcome === 'observed_allowed').length,
    blocked: attempts.filter((e) => e.outcome === 'blocked').length,
    observedWouldBlock: attempts.filter((e) => e.outcome === 'observed_would_block').length,
    derogations: attempts.filter((e) => e.outcome === 'derogation').length,
    firstCheckComplianceRate: pct(firsts.filter(compliant).length, firsts.length),
    preEscalationComplianceRate: pct(attempts.filter(compliant).length, attempts.length),
    correctedAnomalies: attempts.reduce((s, e) => s + (e.correctedCount ?? 0), 0),
    classificationMismatches: attempts.filter((e) => e.classificationMismatch).length,
    typeCorrections: events.filter((e) => e.kind === 'typeCorrection').length,
    avgCoverage: attempts.length ? Math.round(attempts.reduce((s, e) => s + e.coverage, 0) / attempts.length) : 0,
    avgScore: attempts.length ? Math.round(attempts.reduce((s, e) => s + e.score, 0) / attempts.length) : 0,
    byRule: [...byRule].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count),
    byField: [...byField].map(([field, count]) => ({ field, count })).sort((a, b) => b.count - a.count),
    byType: [...byType].map(([type, count]) => ({ type, count })),
    byCategory: [...byCat].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.attempts - a.attempts),
    timeline: [...byDay]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({ date, attempts: v.attempts, compliant: v.compliant, rate: pct(v.compliant, v.attempts) })),
  };
}

function csvCell(v: unknown): string {
  let s = Array.isArray(v) ? v.join('|') : v === null || v === undefined ? '' : String(v);
  // Neutralise l'injection de formules dans les tableurs.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function eventsToCsv(events: StatEvent[]): string {
  const cols: (keyof StatEvent)[] = [
    'ts', 'client', 'ticket', 'kind', 'action', 'outcome', 'selectedType', 'recommendedType', 'classificationMismatch',
    'category', 'subject', 'failedRules', 'failedFields', 'blockerCount', 'score', 'coverage', 'firstAttempt', 'correctedCount', 'demo',
  ];
  const lines = [cols.join(';'), ...events.map((e) => cols.map((c) => csvCell(e[c])).join(';'))];
  return '\uFEFF' + lines.join('\r\n');
}

/** Génère des données FICTIVES de démonstration (marquées demo=true, purgeables). */
export function generateDemoEvents(client: string, days = 30, seed = 42): StatEvent[] {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const fields: FieldKey[] = ['location', 'callbackNumber', 'analysis', 'tasks', 'equipment', 'context', 'title', 'subject', 'description'];
  const weights = [0.16, 0.14, 0.15, 0.11, 0.08, 0.09, 0.04, 0.05, 0.03];
  const cats = ['Logiciel', 'Matériel', 'Réseau', 'Compte et accès', 'Demande de logiciel', "Demande d'accès"];
  const out: StatEvent[] = [];
  const now = Date.now();
  for (let d = days - 1; d >= 0; d--) {
    const n = 8 + Math.floor(rnd() * 10);
    const improvement = (days - d) / days; // amélioration progressive pendant le pilote
    for (let i = 0; i < n; i++) {
      const ticket = `demo-${d}-${i}`;
      const isDemande = rnd() < 0.35;
      const failedFields = fields.filter((_, k) => rnd() < weights[k] * (1.3 - improvement * 1.0));
      const mismatch = rnd() < 0.12 * (1.3 - improvement);
      const ts = new Date(now - d * 86400000 - Math.floor(rnd() * 8) * 3600000).toISOString();
      const category = isDemande ? cats[4 + Math.floor(rnd() * 2)] : cats[Math.floor(rnd() * 4)];
      const subject = isDemande ? (category === "Demande d'accès" ? "Accès - Demande d'accès" : "Logiciel - Demande d'installation") : ['Messagerie - Outlook', 'Accès distant - VPN', 'Poste de travail - Système', 'Impression'][Math.floor(rnd() * 4)];
      const blockerCount = failedFields.length + (mismatch ? 1 : 0);
      const base = {
        client, ticket, selectedType: (isDemande ? 'DEMANDE' : 'INCIDENT') as TicketType, category, subject, demo: true,
        recommendedType: (mismatch ? (isDemande ? 'INCIDENT' : 'DEMANDE') : isDemande ? 'DEMANDE' : 'INCIDENT') as RecommendedType,
        classificationMismatch: mismatch, coverage: rnd() < 0.05 ? 89 : 100,
      };
      out.push({ ...base, ts, kind: 'check', failedRules: [], failedFields: [], blockerCount: 0, score: 100 });
      out.push({
        ...base, ts, kind: 'attempt', action: rnd() < 0.8 ? 'escalate' : 'transfer', outcome: blockerCount ? 'blocked' : 'allowed',
        failedRules: [...failedFields.map((f) => `dmb-${f}`), ...(mismatch ? ['dmb-classification'] : [])], failedFields, blockerCount,
        score: Math.max(30, 100 - blockerCount * 11), firstAttempt: true,
      });
      if (blockerCount) {
        const fixed = rnd() < 0.85;
        if (mismatch && fixed && rnd() < 0.6) out.push({ ...base, ts, kind: 'typeCorrection', failedRules: [], failedFields: [], blockerCount: 0, score: 100 });
        out.push({
          ...base, ts, kind: 'attempt', action: 'escalate', outcome: fixed ? 'allowed' : rnd() < 0.5 ? 'derogation' : 'blocked',
          failedRules: fixed ? [] : ['dmb-analysis'], failedFields: fixed ? [] : ['analysis'], blockerCount: fixed ? 0 : 1,
          score: fixed ? 100 : 89, firstAttempt: false, correctedCount: fixed ? blockerCount : Math.max(0, blockerCount - 1),
        });
      }
    }
  }
  return out;
}
