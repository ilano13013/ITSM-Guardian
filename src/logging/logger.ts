/**
 * Journalisation minimale et locale.
 * Aucune donnée de ticket ni donnée personnelle n'est journalisée : seulement des
 * événements techniques (détection, diagnostic, erreurs). Aucune télémétrie externe.
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  ts: string;
  level: LogLevel;
  scope: string;
  message: string;
}

const ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };
const buffer: LogEntry[] = [];
const MAX = 200;
let minLevel: LogLevel = 'info';

export function setLogLevel(level: LogLevel): void {
  minLevel = level;
}

export function getLogs(): LogEntry[] {
  return [...buffer];
}

export function clearLogs(): void {
  buffer.length = 0;
}

export function createLogger(scope: string) {
  const log = (level: LogLevel, message: string) => {
    if (ORDER[level] < ORDER[minLevel]) return;
    const entry = { ts: new Date().toISOString(), level, scope, message: message.slice(0, 300) };
    buffer.push(entry);
    if (buffer.length > MAX) buffer.shift();
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.debug;
    fn(`[ITSM Guardian][${scope}] ${entry.message}`);
  };
  return {
    debug: (m: string) => log('debug', m),
    info: (m: string) => log('info', m),
    warn: (m: string) => log('warn', m),
    error: (m: string) => log('error', m),
  };
}
