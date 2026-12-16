/**
 * Résolution des sélecteurs configurés et lecture/écriture des valeurs dans le DOM.
 *
 * Stratégies : `css:` (défaut, ` >>> ` pour traverser un shadow root ouvert),
 * `label:` (libellé visible → contrôle associé), `xpath:`.
 * Les iframes de même origine sont traversées via `frames` ; une iframe d'une autre
 * origine n'est pas accessible (limite documentée).
 *
 * Aucun sélecteur EasyVista réel n'est codé ici : les sélecteurs proviennent
 * exclusivement du profil client (association visuelle ou saisie manuelle).
 */
import { normalize } from '@/core/text/normalize';
import type { FieldMapping } from '@/core/types';

export type Root = Document | ShadowRoot | Element;

export interface ResolveDiagnostic {
  selector: string;
  matches: number;
  error?: string;
}

export interface ResolveResult {
  element: Element | null;
  usedSelector: string | null;
  usedIndex: number;
  diagnostics: ResolveDiagnostic[];
  frameError?: string;
}

function parse(selector: string): { strategy: 'css' | 'label' | 'xpath'; expr: string } {
  const m = selector.match(/^(css|label|xpath):([\s\S]*)$/);
  if (m) return { strategy: m[1] as 'css' | 'label' | 'xpath', expr: m[2].trim() };
  return { strategy: 'css', expr: selector.trim() };
}

function queryCssPiercing(root: Root, expr: string): Element[] {
  const parts = expr.split(/\s*>>>\s*/);
  let scopes: (Document | ShadowRoot | Element)[] = [root];
  for (let i = 0; i < parts.length; i++) {
    const next: Element[] = [];
    for (const s of scopes) next.push(...Array.from(s.querySelectorAll(parts[i])));
    if (i === parts.length - 1) return next;
    scopes = next.map((e) => e.shadowRoot).filter((x): x is ShadowRoot => !!x);
  }
  return [];
}

const CONTROL_SELECTOR = 'input:not([type=hidden]):not([type=button]):not([type=submit]), select, textarea, [contenteditable=""], [contenteditable="true"], iframe';

function controlForLabel(label: Element, doc: Document): Element | null {
  const forId = label.getAttribute('for');
  if (forId) {
    const el = doc.getElementById(forId);
    if (el) return el;
  }
  const inner = label.querySelector(CONTROL_SELECTOR);
  if (inner) return inner;
  const labelledby = label.id ? doc.querySelector(`[aria-labelledby~="${CSS.escape(label.id)}"]`) : null;
  if (labelledby) return labelledby;
  // Contrôle le plus proche suivant le libellé dans le même conteneur.
  let container: Element | null = label.parentElement;
  for (let depth = 0; container && depth < 3; depth++, container = container.parentElement) {
    const candidates = Array.from(container.querySelectorAll(CONTROL_SELECTOR));
    const after = candidates.find((c) => label.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (after) return after;
  }
  return null;
}

function queryLabel(root: Root, text: string): Element[] {
  const doc = (root as Node).ownerDocument ?? (root as Document);
  const target = normalize(text).replace(/[:*\s]+$/, '');
  const labels = Array.from(root.querySelectorAll('label, [role="label"], .label, th, dt, span, div'))
    .filter((el) => el.children.length <= 2)
    .filter((el) => normalize(el.textContent).replace(/[:*\s]+$/, '') === target);
  // Les éléments <label> sont prioritaires.
  labels.sort((a, b) => Number(b.tagName === 'LABEL') - Number(a.tagName === 'LABEL'));
  const out: Element[] = [];
  for (const l of labels) {
    const c = controlForLabel(l, doc);
    if (c && !out.includes(c)) out.push(c);
  }
  // aria-label direct.
  for (const el of Array.from(root.querySelectorAll('[aria-label]'))) {
    if (normalize(el.getAttribute('aria-label')) === target && !out.includes(el)) out.push(el);
  }
  return out;
}

function queryXPath(root: Root, expr: string): Element[] {
  const doc = (root as Node).ownerDocument ?? (root as Document);
  const res = doc.evaluate(expr, root, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null);
  const out: Element[] = [];
  for (let i = 0; i < res.snapshotLength; i++) {
    const n = res.snapshotItem(i);
    if (n instanceof doc.defaultView!.Element) out.push(n as Element);
  }
  return out;
}

export function querySelectorStrategy(root: Root, selector: string): Element[] {
  const { strategy, expr } = parse(selector);
  if (!expr) return [];
  if (strategy === 'label') return queryLabel(root, expr);
  if (strategy === 'xpath') return queryXPath(root, expr);
  return queryCssPiercing(root, expr);
}

/** Résout la chaîne d'iframes (même origine) à partir du document principal. */
export function resolveFrames(doc: Document, frames: string[]): { doc: Document | null; error?: string } {
  let current: Document = doc;
  for (const f of frames) {
    const el = querySelectorStrategy(current, f)[0];
    if (!el || el.tagName !== 'IFRAME') return { doc: null, error: `Iframe introuvable : ${f}` };
    try {
      const inner = (el as HTMLIFrameElement).contentDocument;
      if (!inner) return { doc: null, error: `Iframe non accessible (origine différente ?) : ${f}` };
      current = inner;
    } catch {
      return { doc: null, error: `Iframe d'une autre origine, inaccessible : ${f}` };
    }
  }
  return { doc: current };
}

/** Résout un élément par ordre de priorité des sélecteurs (principal puis secours). */
export function resolveElement(doc: Document, selectors: string[], frames: string[] = []): ResolveResult {
  const diagnostics: ResolveDiagnostic[] = [];
  const f = resolveFrames(doc, frames);
  if (!f.doc) return { element: null, usedSelector: null, usedIndex: -1, diagnostics, frameError: f.error };
  let found: { el: Element; sel: string; idx: number } | null = null;
  selectors.forEach((sel, idx) => {
    try {
      const els = querySelectorStrategy(f.doc!, sel);
      diagnostics.push({ selector: sel, matches: els.length });
      if (!found && els.length) found = { el: els[0], sel, idx };
    } catch (e) {
      diagnostics.push({ selector: sel, matches: 0, error: e instanceof Error ? e.message : String(e) });
    }
  });
  const r = found as { el: Element; sel: string; idx: number } | null;
  return { element: r?.el ?? null, usedSelector: r?.sel ?? null, usedIndex: r?.idx ?? -1, diagnostics };
}

/** Lit la valeur textuelle d'un élément de formulaire, d'un éditeur riche ou d'un élément d'affichage. */
export function readElementValue(el: Element, kind: FieldMapping['kind'] = 'auto'): string {
  const tag = el.tagName;
  if (tag === 'SELECT') {
    const s = el as HTMLSelectElement;
    const opt = s.selectedOptions?.[0];
    // Une option de valeur vide est considérée comme un libellé d'invite (« -- Sélectionner -- »).
    if (!opt || opt.value === '') return '';
    return (opt.text || opt.value).trim();
  }
  if (tag === 'INPUT') {
    const i = el as HTMLInputElement;
    // Sécurité : un champ mot de passe n'est jamais lu, même s'il est mappé par erreur.
    if (i.type === 'password') return '';
    if (i.type === 'checkbox' || i.type === 'radio') return i.checked ? i.value || 'oui' : '';
    return i.value ?? '';
  }
  if (tag === 'TEXTAREA') return (el as HTMLTextAreaElement).value ?? '';
  if (tag === 'IFRAME') {
    try {
      const body = (el as HTMLIFrameElement).contentDocument?.body;
      return body ? (body.innerText ?? body.textContent ?? '').trim() : '';
    } catch {
      return '';
    }
  }
  const html = el as HTMLElement;
  // Champs « combobox » rendus en texte : valeur portée par un input interne si présent.
  if (kind !== 'text' && kind !== 'richtext') {
    const inner = el.querySelector('input:not([type=hidden]), select, textarea');
    if (inner) return readElementValue(inner, kind);
  }
  const text = html.innerText !== undefined && html.innerText !== '' ? html.innerText : html.textContent ?? '';
  return text.replace(/\u00a0/g, ' ').trim();
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
}

/**
 * Écrit une valeur dans un champ (uniquement après validation explicite du technicien).
 * Déclenche les événements input/change pour que l'application hôte prenne en compte la saisie.
 * Retourne false si le champ ne peut pas être modifié (lecture seule, valeur absente de la liste…).
 */
export function writeElementValue(el: Element, value: string): boolean {
  const fire = () => {
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  if (el.tagName === 'SELECT') {
    const s = el as HTMLSelectElement;
    if (s.disabled) return false;
    const target = normalize(value);
    const opt = Array.from(s.options).find((o) => normalize(o.text) === target || normalize(o.value) === target);
    if (!opt) return false;
    s.value = opt.value;
    fire();
    return true;
  }
  if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    const i = el as HTMLInputElement;
    if (i.readOnly || i.disabled) return false;
    setNativeValue(i, value);
    fire();
    return true;
  }
  const html = el as HTMLElement;
  if (html.isContentEditable || html.getAttribute('contenteditable') === 'true' || html.getAttribute('contenteditable') === '') {
    html.innerText = value;
    fire();
    return true;
  }
  if (el.tagName === 'IFRAME') {
    try {
      const body = (el as HTMLIFrameElement).contentDocument?.body;
      if (body?.isContentEditable || body?.getAttribute('contenteditable') === 'true') {
        body.innerText = value;
        fire();
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* Génération de sélecteurs robustes (association visuelle)             */
/* ------------------------------------------------------------------ */

function isStableToken(s: string): boolean {
  // Exclut les identifiants générés (longues suites de chiffres, hachages).
  return !!s && s.length < 60 && !/\d{4,}/.test(s) && !/[a-f0-9]{8,}/i.test(s) && !/^(ng|ember|react|ext-gen|x-auto|gwt)/i.test(s);
}

function cssPath(el: Element): string {
  const parts: string[] = [];
  let cur: Element | null = el;
  while (cur && cur.nodeType === 1 && parts.length < 6) {
    let part = cur.tagName.toLowerCase();
    if (cur.id && isStableToken(cur.id)) {
      parts.unshift(`#${CSS.escape(cur.id)}`);
      break;
    }
    const parent: Element | null = cur.parentElement;
    if (parent) {
      const same = Array.from(parent.children).filter((c) => c.tagName === cur!.tagName);
      if (same.length > 1) part += `:nth-of-type(${same.indexOf(cur) + 1})`;
    }
    parts.unshift(part);
    cur = parent;
  }
  return parts.join(' > ');
}

function findLabelText(el: Element): string | null {
  const doc = el.ownerDocument;
  if (el.id) {
    const l = doc.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (l?.textContent?.trim()) return l.textContent.trim().replace(/[:*\s]+$/, '');
  }
  const wrapping = el.closest('label');
  if (wrapping?.textContent?.trim()) return wrapping.textContent.trim().replace(/[:*\s]+$/, '');
  const aria = el.getAttribute('aria-label');
  if (aria) return aria.trim();
  return null;
}

/**
 * Propose plusieurs sélecteurs pour un élément cliqué (principal + secours),
 * du plus stable au plus fragile. Chaque candidat est vérifié (unicité).
 */
export function generateSelectorCandidates(el: Element): string[] {
  const doc = el.ownerDocument;
  const out: string[] = [];
  const add = (sel: string) => {
    if (out.includes(sel)) return;
    try {
      const found = querySelectorStrategy(doc, sel);
      if (found.length === 1 && found[0] === el) out.push(sel);
    } catch {
      /* sélecteur invalide ignoré */
    }
  };
  if (el.id && isStableToken(el.id)) add(`css:#${CSS.escape(el.id)}`);
  const name = el.getAttribute('name');
  if (name && isStableToken(name)) add(`css:${el.tagName.toLowerCase()}[name="${CSS.escape(name)}"]`);
  for (const attr of Array.from(el.attributes)) {
    if (/^data-/.test(attr.name) && attr.value && isStableToken(attr.value)) add(`css:[${attr.name}="${CSS.escape(attr.value)}"]`);
  }
  const aria = el.getAttribute('aria-label');
  if (aria) add(`css:[aria-label="${CSS.escape(aria)}"]`);
  const label = findLabelText(el);
  if (label) add(`label:${label}`);
  add(`css:${cssPath(el)}`);
  return out.slice(0, 5);
}

/** Pour un bouton : sélecteurs incluant le texte visible via XPath (secours). */
export function generateActionSelectorCandidates(el: Element): string[] {
  const out = generateSelectorCandidates(el);
  const text = (el.textContent ?? '').trim();
  if (text && text.length < 40 && !text.includes('"')) {
    const xp = `xpath://${el.tagName.toLowerCase()}[normalize-space(.)="${text}"]`;
    try {
      const found = querySelectorStrategy(el.ownerDocument, xp);
      if (found.length === 1 && !out.includes(xp)) out.push(xp);
    } catch {
      /* ignoré */
    }
  }
  return out.slice(0, 5);
}
