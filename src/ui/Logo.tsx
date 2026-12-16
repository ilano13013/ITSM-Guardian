/** Logo ITSM Guardian : bouclier + coche de validation (protection et qualité). */
export function LogoMark({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} role="img" aria-label="ITSM Guardian">
      <defs>
        <linearGradient id="igShield" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2F6BFF" />
          <stop offset="1" stopColor="#1843B8" />
        </linearGradient>
      </defs>
      <path d="M32 4 L54 12 V30 C54 44.5 44.6 55.2 32 60 C19.4 55.2 10 44.5 10 30 V12 Z" fill="#0B1530" />
      <path d="M32 9 L49.5 15.4 V30 C49.5 41.8 42.1 50.6 32 54.8 C21.9 50.6 14.5 41.8 14.5 30 V15.4 Z" fill="url(#igShield)" />
      <path d="M22.5 31.5 L29 38 L42.5 24.5" fill="none" stroke="#FFFFFF" strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Wordmark({ compact = false, inverted = false }: { compact?: boolean; inverted?: boolean }) {
  return (
    <div className="flex items-center gap-2 select-none">
      <LogoMark size={compact ? 24 : 32} />
      <div className="leading-tight">
        <div className={`font-semibold tracking-tight ${compact ? 'text-[13px]' : 'text-base'} ${inverted ? 'text-white' : 'text-night-900 dark:text-white'}`}>
          ITSM <span className="text-electric-500">Guardian</span>
        </div>
        {!compact && <div className={`text-[11px] ${inverted ? 'text-electric-200' : 'text-slate-500 dark:text-slate-400'}`}>Quality before escalation</div>}
      </div>
    </div>
  );
}
