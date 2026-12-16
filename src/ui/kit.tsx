/** Composants d'interface homogènes (panneau technicien et console). */
import type { ReactNode, ButtonHTMLAttributes } from 'react';
import { AlertOctagon, AlertTriangle, CheckCircle2, CircleDashed, HelpCircle, Info, MinusCircle } from 'lucide-react';
import type { CheckStatus, Severity } from '@/core/types';
import { STATUS_LABELS } from '@/core/types';

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ');
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export function Button({ variant = 'secondary', size = 'md', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }) {
  const v: Record<Variant, string> = {
    primary: 'bg-electric-500 hover:bg-electric-600 text-white shadow-sm',
    secondary: 'bg-white hover:bg-slate-50 text-night-900 border border-slate-200 dark:bg-night-800 dark:hover:bg-night-700 dark:text-slate-100 dark:border-night-600',
    ghost: 'hover:bg-slate-100 text-slate-600 dark:hover:bg-night-700 dark:text-slate-300',
    danger: 'bg-block-600 hover:bg-block-700 text-white',
    success: 'bg-ok-600 hover:bg-ok-700 text-white',
  };
  return (
    <button
      type="button"
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-md font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-400 disabled:opacity-50 disabled:cursor-not-allowed',
        size === 'sm' ? 'px-2 py-1 text-xs' : 'px-3 py-1.5 text-sm',
        v[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Card({ title, icon, actions, children, className }: { title?: ReactNode; icon?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-lg border border-slate-200 bg-white dark:border-night-700 dark:bg-night-900', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 dark:border-night-700">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {icon}
            {title}
          </h3>
          {actions}
        </header>
      )}
      <div className="p-3">{children}</div>
    </section>
  );
}

export const STATUS_STYLE: Record<CheckStatus | 'NONE', { text: string; bg: string; dot: string }> = {
  COMPLIANT: { text: 'text-ok-700 dark:text-ok-500', bg: 'bg-ok-50 dark:bg-ok-700/20', dot: 'bg-ok-500' },
  NON_COMPLIANT: { text: 'text-block-700 dark:text-block-500', bg: 'bg-block-50 dark:bg-block-700/20', dot: 'bg-block-500' },
  TO_CONFIRM: { text: 'text-warn-700 dark:text-warn-500', bg: 'bg-warn-50 dark:bg-warn-700/20', dot: 'bg-warn-500' },
  NOT_APPLICABLE: { text: 'text-slate-500', bg: 'bg-slate-100 dark:bg-night-800', dot: 'bg-slate-400' },
  UNVERIFIABLE: { text: 'text-slate-600 dark:text-slate-300', bg: 'bg-slate-100 dark:bg-night-800', dot: 'bg-slate-400' },
  NONE: { text: 'text-slate-500', bg: 'bg-slate-100 dark:bg-night-800', dot: 'bg-slate-300' },
};

/** Statut avec icône ET libellé (l'information n'est jamais portée par la couleur seule). */
export function StatusIcon({ status, severity, size = 16 }: { status: CheckStatus | 'NONE'; severity?: Severity | null; size?: number }) {
  const label = status === 'NONE' ? 'Non évalué' : STATUS_LABELS[status];
  const common = { size, 'aria-label': label, role: 'img' } as const;
  if (status === 'COMPLIANT') return <CheckCircle2 {...common} className="shrink-0 text-ok-500" />;
  if (status === 'NON_COMPLIANT') return severity === 'BLOCKER' ? <AlertOctagon {...common} className="shrink-0 text-block-500" /> : <AlertTriangle {...common} className="shrink-0 text-warn-500" />;
  if (status === 'TO_CONFIRM') return severity === 'BLOCKER' ? <AlertOctagon {...common} className="shrink-0 text-block-500" /> : <HelpCircle {...common} className="shrink-0 text-warn-500" />;
  if (status === 'NOT_APPLICABLE') return <MinusCircle {...common} className="shrink-0 text-slate-400" />;
  if (status === 'UNVERIFIABLE') return <CircleDashed {...common} className="shrink-0 text-slate-400" />;
  return <Info {...common} className="shrink-0 text-slate-300" />;
}

export function StatusBadge({ status, severity }: { status: CheckStatus | 'NONE'; severity?: Severity | null }) {
  const s = STATUS_STYLE[status];
  const label = status === 'NONE' ? 'Non évalué' : STATUS_LABELS[status];
  const tone =
    status === 'NON_COMPLIANT' || (status === 'TO_CONFIRM' && severity === 'BLOCKER') || (status === 'UNVERIFIABLE' && severity === 'BLOCKER')
      ? 'bg-block-50 text-block-700 dark:bg-block-700/20 dark:text-block-500'
      : status === 'TO_CONFIRM'
        ? 'bg-warn-50 text-warn-700 dark:bg-warn-700/20 dark:text-warn-500'
        : `${s.bg} ${s.text}`;
  return <span className={cx('inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap', tone)}>{label}</span>;
}

export function SeverityBadge({ severity }: { severity: Severity | null }) {
  if (!severity) return null;
  const map: Record<Severity, string> = {
    BLOCKER: 'bg-block-600 text-white',
    WARNING: 'bg-warn-500 text-night-950',
    INFO: 'bg-electric-100 text-electric-800 dark:bg-electric-800/40 dark:text-electric-200',
  };
  const label: Record<Severity, string> = { BLOCKER: 'Bloquant', WARNING: 'Avertissement', INFO: 'Info' };
  return <span className={cx('rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide', map[severity])}>{label[severity]}</span>;
}

export function ScoreRing({ value, size = 64, stroke = 7, label, inverted = false }: { value: number; size?: number; stroke?: number; label?: string; inverted?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = value >= 90 ? '#16A34A' : value >= 70 ? '#F59E0B' : '#EF4444';
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Score de conformité'}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="currentColor" strokeWidth={stroke} fill="none" className={inverted ? 'text-night-700' : 'text-slate-200 dark:text-night-700'} />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: 'stroke-dashoffset 400ms ease' }} />
      </svg>
      <span className={cx('absolute text-sm font-semibold', inverted ? 'text-white' : 'text-night-900 dark:text-white')} data-testid="ig-score">{value}%</span>
    </div>
  );
}

export function ProgressBar({ value, tone = 'electric', label }: { value: number; tone?: 'electric' | 'ok' | 'warn' | 'block'; label?: string }) {
  const color = { electric: 'bg-electric-500', ok: 'bg-ok-500', warn: 'bg-warn-500', block: 'bg-block-500' }[tone];
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-night-700" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cx('h-full rounded-full transition-all duration-500', color)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700 dark:text-slate-200">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  );
}

export const inputClass =
  'w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-night-900 placeholder:text-slate-400 focus:border-electric-500 focus:outline-none focus:ring-2 focus:ring-electric-200 dark:border-night-600 dark:bg-night-800 dark:text-slate-100 dark:focus:ring-electric-800';

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return (
    <label className={cx('flex items-start gap-3', disabled && 'opacity-60')}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative mt-0.5 inline-flex h-5 w-9 shrink-0 rounded-full transition-colors', checked ? 'bg-electric-500' : 'bg-slate-300 dark:bg-night-600')}
      >
        <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-4' : 'translate-x-0.5')} />
      </button>
      <span className="text-sm">
        <span className="font-medium text-slate-800 dark:text-slate-100">{label}</span>
        {description && <span className="block text-xs text-slate-500 dark:text-slate-400">{description}</span>}
      </span>
    </label>
  );
}
