import { X } from 'lucide-react';
import type { GuardianController, GuardianState } from '../controller';
import { cx } from '@/ui/kit';

export function Toasts({ ctl, state, offset }: { ctl: GuardianController; state: GuardianState; offset: number }) {
  return (
    <div className="pointer-events-none fixed bottom-4 z-[2147483500] flex w-80 flex-col gap-2" style={{ right: offset + 16 }} aria-live="polite">
      {state.toasts.map((t) => (
        <div
          key={t.id}
          role={t.tone === 'error' ? 'alert' : 'status'}
          data-testid="ig-toast"
          className={cx(
            'ig-fade-in pointer-events-auto flex items-start gap-2 rounded-lg px-3 py-2 text-[13px] shadow-panel',
            t.tone === 'success' && 'bg-ok-600 text-white',
            t.tone === 'info' && 'bg-night-800 text-white',
            t.tone === 'warning' && 'bg-warn-500 text-night-950',
            t.tone === 'error' && 'bg-block-600 text-white',
          )}
        >
          <span className="flex-1">{t.text}</span>
          <button onClick={() => ctl.dismissToast(t.id)} aria-label="Fermer la notification" className="opacity-70 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}
