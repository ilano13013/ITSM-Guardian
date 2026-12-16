import { useEffect, useRef, useState } from 'react';
import { Crosshair, X } from 'lucide-react';
import type { GuardianController, GuardianState } from '../controller';
import { ACTION_LABELS, FIELD_LABELS } from '@/core/types';
import { generateSelectorCandidates } from '@/adapters/dom/selectors';
import { Button } from '@/ui/kit';

interface Rect { top: number; left: number; width: number; height: number }

/** Liste les documents accessibles (principal + iframes de même origine, récursivement). */
function accessibleDocs(root: Document, depth = 0): Document[] {
  const out = [root];
  if (depth > 3) return out;
  for (const f of Array.from(root.querySelectorAll('iframe'))) {
    try {
      const d = f.contentDocument;
      if (d) out.push(...accessibleDocs(d, depth + 1));
    } catch {
      /* iframe d'une autre origine : inaccessible */
    }
  }
  return out;
}

/** Position d'un élément dans le repère de la fenêtre principale et chaîne d'iframes. */
function locate(el: Element): { rect: Rect; frames: string[] } {
  const r = el.getBoundingClientRect();
  let top = r.top;
  let left = r.left;
  const frames: string[] = [];
  let doc = el.ownerDocument;
  while (doc !== document) {
    const parentWin = doc.defaultView?.parent;
    const frameEl = Array.from(parentWin?.document.querySelectorAll('iframe') ?? []).find((f) => {
      try { return f.contentDocument === doc; } catch { return false; }
    });
    if (!frameEl) break;
    const fr = frameEl.getBoundingClientRect();
    top += fr.top;
    left += fr.left;
    frames.unshift(generateSelectorCandidates(frameEl)[0] ?? 'css:iframe');
    doc = frameEl.ownerDocument;
  }
  return { rect: { top, left, width: r.width, height: r.height }, frames };
}

export function Picker({ ctl, state, host }: { ctl: GuardianController; state: GuardianState; host: Element }) {
  const target = state.picker!.target;
  const [hover, setHover] = useState<Rect | null>(null);
  const [chosen, setChosen] = useState<{ candidates: string[]; frames: string[]; rect: Rect } | null>(null);
  const chosenRef = useRef(chosen);
  chosenRef.current = chosen;

  useEffect(() => {
    const docs = accessibleDocs(document);
    const isOurs = (e: Event) => e.composedPath().includes(host);
    const move = (e: MouseEvent) => {
      if (chosenRef.current || isOurs(e)) return;
      const el = e.target as Element;
      if (el?.nodeType === 1) setHover(locate(el).rect);
    };
    const click = (e: MouseEvent) => {
      if (isOurs(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (chosenRef.current) return;
      const el = e.target as Element;
      if (!el || el.nodeType !== 1) return;
      const { rect, frames } = locate(el);
      setChosen({ candidates: ctl.candidatesFor(el), frames, rect });
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') ctl.cancelPicker();
    };
    for (const d of docs) {
      d.addEventListener('mousemove', move, true);
      d.addEventListener('click', click, true);
      d.addEventListener('keydown', key, true);
    }
    return () => {
      for (const d of docs) {
        d.removeEventListener('mousemove', move, true);
        d.removeEventListener('click', click, true);
        d.removeEventListener('keydown', key, true);
      }
    };
  }, [ctl, host]);

  const label = target.type === 'field' ? FIELD_LABELS[target.key] : ACTION_LABELS[target.key];
  const box = chosen?.rect ?? hover;

  return (
    <>
      {box && (
        <div
          className="pointer-events-none fixed z-[2147483400] rounded border-2 border-electric-500 bg-electric-500/10"
          style={{ top: box.top - 2, left: box.left - 2, width: box.width + 4, height: box.height + 4 }}
        />
      )}
      <div className="pointer-events-auto fixed left-1/2 top-3 z-[2147483650] w-[440px] -translate-x-1/2 rounded-lg bg-night-900 p-3 text-white shadow-2xl" role="dialog" aria-label="Association visuelle">
        <div className="flex items-center gap-2">
          <Crosshair size={16} className="text-electric-300" />
          <div className="flex-1 text-sm">
            Associer : <strong>{label}</strong>
            <div className="text-[11px] text-electric-200/80">{chosen ? 'Vérifiez les sélecteurs générés puis enregistrez.' : "Cliquez sur l'élément correspondant dans l'interface (Échap pour annuler)."}</div>
          </div>
          <button onClick={() => ctl.cancelPicker()} aria-label="Annuler" className="rounded p-1 hover:bg-night-700">
            <X size={16} />
          </button>
        </div>
        {chosen && (
          <div className="mt-2 space-y-2">
            {chosen.candidates.length ? (
              <ol className="list-decimal space-y-0.5 pl-5 font-mono text-[11px]" data-testid="ig-picker-candidates">
                {chosen.candidates.map((c, i) => (
                  <li key={c} className="break-all">
                    {c} <span className="font-sans text-electric-200/70">{i === 0 ? '(principal)' : '(secours)'}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="text-[12px] text-warn-500">Aucun sélecteur unique n'a pu être généré pour cet élément. Choisissez un élément plus spécifique.</div>
            )}
            {chosen.frames.length > 0 && <div className="text-[11px] text-electric-200/80">Iframe(s) : {chosen.frames.join(' → ')}</div>}
            <div className="flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" className="!text-white hover:!bg-night-700" onClick={() => setChosen(null)}>
                Choisir un autre élément
              </Button>
              <Button size="sm" variant="primary" disabled={!chosen.candidates.length} onClick={() => void ctl.saveMapping(target, chosen.candidates, chosen.frames)} data-testid="ig-picker-save">
                Enregistrer l'association
              </Button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
