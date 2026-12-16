import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PROFILES } from '@/clients';
import { ConfigurableDomAdapter } from '@/adapters/configurable';
import { generateSelectorCandidates, querySelectorStrategy, readElementValue, resolveElement, writeElementValue } from '@/adapters/dom/selectors';
import { ActionInterceptor, type InterceptorHooks } from '@/content/interceptor';
import { ClientProfileSchema } from '@/core/types';

const DMB = DEFAULT_PROFILES[0];

function form(html: string) {
  document.body.innerHTML = html;
}

const SIM_FORM = `
  <div id="sim-ticket-number">INC-000123</div>
  <div class="sim-field" data-sim-field="ticketType"><label for="sim-type">Type</label>
    <select id="sim-type"><option value="">-- Sélectionner --</option><option value="inc">Incident</option><option value="dem">Demande</option></select></div>
  <div class="sim-field" data-sim-field="title"><label for="sim-title">Titre</label><input id="sim-title" value="Outlook — Impossible d'envoyer"></div>
  <div class="sim-field" data-sim-field="location"><label for="sim-location">Localisation</label><input id="sim-location" value=""></div>
  <div class="sim-field" data-sim-field="description"><label>Description</label><div id="sim-description" contenteditable="true">Texte riche</div></div>
  <button id="sim-btn-save">Enregistrer</button>
  <button id="sim-btn-escalate"><span class="icon"></span><span>Escalader</span></button>
  <button id="sim-btn-transfer">Transférer</button>
`;

describe('Résolution des sélecteurs', () => {
  beforeEach(() => form(SIM_FORM));

  it('css, label et xpath', () => {
    expect(querySelectorStrategy(document, 'css:#sim-title')[0]?.id).toBe('sim-title');
    expect(querySelectorStrategy(document, '#sim-title')[0]?.id).toBe('sim-title');
    expect(querySelectorStrategy(document, 'label:Localisation')[0]?.id).toBe('sim-location');
    expect(querySelectorStrategy(document, 'label:Description')[0]?.id).toBe('sim-description');
    expect(querySelectorStrategy(document, 'xpath://button[normalize-space(.)="Transférer"]')[0]?.id).toBe('sim-btn-transfer');
  });

  it('bascule sur un sélecteur de secours et diagnostique', () => {
    const r = resolveElement(document, ['css:#introuvable', 'css:[data-sim-field="location"] input']);
    expect(r.element?.id).toBe('sim-location');
    expect(r.usedIndex).toBe(1);
    expect(r.diagnostics[0].matches).toBe(0);
  });

  it('sélecteur invalide : aucune exception, diagnostic d\'erreur', () => {
    const r = resolveElement(document, ['css:###', 'css:#sim-title']);
    expect(r.element?.id).toBe('sim-title');
    expect(r.diagnostics[0].error).toBeTruthy();
  });

  it('ne lit jamais un champ mot de passe', () => {
    document.body.innerHTML = '<input id="pw" type="password" value="secret">';
    expect(readElementValue(document.getElementById('pw')!)).toBe('');
  });

  it('lit select (option d\'invite = vide), input, contenteditable', () => {
    expect(readElementValue(document.getElementById('sim-type')!)).toBe('');
    (document.getElementById('sim-type') as HTMLSelectElement).value = 'inc';
    expect(readElementValue(document.getElementById('sim-type')!)).toBe('Incident');
    expect(readElementValue(document.getElementById('sim-description')!, 'richtext')).toBe('Texte riche');
  });

  it('écrit dans les champs en déclenchant input/change', () => {
    const input = document.getElementById('sim-location') as HTMLInputElement;
    const spy = vi.fn();
    input.addEventListener('input', spy);
    expect(writeElementValue(input, 'Agence de Lyon')).toBe(true);
    expect(input.value).toBe('Agence de Lyon');
    expect(spy).toHaveBeenCalled();
    expect(writeElementValue(document.getElementById('sim-type')!, 'Demande')).toBe(true);
    expect(writeElementValue(document.getElementById('sim-type')!, 'Valeur inexistante')).toBe(false);
    input.readOnly = true;
    expect(writeElementValue(input, 'x')).toBe(false);
  });

  it('génère des sélecteurs candidats uniques et vérifiés', () => {
    const c = generateSelectorCandidates(document.getElementById('sim-location')!);
    expect(c[0]).toBe('css:#sim-location');
    expect(c).toContain('label:Localisation');
    for (const sel of c) expect(querySelectorStrategy(document, sel)).toHaveLength(1);
  });

  it('traverse un shadow root ouvert (>>>)', () => {
    const host = document.createElement('div');
    host.id = 'host';
    document.body.appendChild(host);
    host.attachShadow({ mode: 'open' }).innerHTML = '<input id="inner" value="ok">';
    expect(querySelectorStrategy(document, 'css:#host >>> #inner')[0]?.id).toBe('inner');
  });

  it('traverse une iframe de même origine', () => {
    const iframe = document.createElement('iframe');
    iframe.id = 'frame-form';
    document.body.appendChild(iframe);
    iframe.contentDocument!.body.innerHTML = '<textarea id="analysis">Analyse en iframe</textarea>';
    const r = resolveElement(document, ['css:#analysis'], ['css:#frame-form']);
    expect(readElementValue(r.element!)).toBe('Analyse en iframe');
    const missing = resolveElement(document, ['css:#analysis'], ['css:#absent']);
    expect(missing.element).toBeNull();
    expect(missing.frameError).toContain('Iframe introuvable');
  });
});

describe('Adaptateur configurable', () => {
  beforeEach(() => form(SIM_FORM));

  it('lit un instantané et marque les champs absents comme non détectés', () => {
    const a = new ConfigurableDomAdapter(DMB, document);
    const { snapshot, diagnostics } = a.readSnapshot();
    expect(snapshot.ticketNumber).toEqual({ detected: true, value: 'INC-000123' });
    expect(snapshot.title?.value).toContain('Outlook');
    expect(snapshot.location).toEqual({ detected: true, value: '' });
    expect(snapshot.callbackNumber).toEqual({ detected: false, value: null });
    const d = diagnostics.find((x) => x.key === 'callbackNumber')!;
    expect(d.configured).toBe(true);
    expect(d.detected).toBe(false);
    expect(diagnostics.find((x) => x.key === 'attachments')!.configured).toBe(false);
  });

  it('suit les modifications dynamiques du DOM (changement de structure)', () => {
    const a = new ConfigurableDomAdapter(DMB, document);
    expect(a.readSnapshot().snapshot.location?.detected).toBe(true);
    const field = document.querySelector('[data-sim-field="location"]')!;
    field.outerHTML = '<div data-sim-field="site"><label for="sim-site-v2">Site / Lieu</label><input id="sim-site-v2"></div>';
    expect(a.readSnapshot().snapshot.location?.detected).toBe(false);
  });

  it('identifie les actions, y compris sur un élément enfant du bouton', () => {
    const a = new ConfigurableDomAdapter(DMB, document);
    const span = document.querySelector('#sim-btn-escalate span:last-child')!;
    expect(a.matchAction(span)?.key).toBe('escalate');
    expect(a.matchAction(document.getElementById('sim-btn-save'))?.key).toBe('save');
    expect(a.matchAction(document.getElementById('sim-title'))).toBeNull();
    expect(a.diagnoseActions().every((d) => d.detected)).toBe(true);
  });

  it('un profil sans sélecteur ne détecte rien (aucun sélecteur inventé)', () => {
    const blank = ClientProfileSchema.parse({ ...DMB, fields: [], actions: [] });
    const a = new ConfigurableDomAdapter(blank, document);
    const { snapshot } = a.readSnapshot();
    expect(Object.values(snapshot).every((v) => !v?.detected)).toBe(true);
    expect(a.matchAction(document.getElementById('sim-btn-escalate'))).toBeNull();
  });
});

describe('Intercepteur d\'actions', () => {
  let counts: Record<string, number>;
  let adapter: ConfigurableDomAdapter;
  let interceptor: ActionInterceptor | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    form(SIM_FORM);
    counts = { save: 0, escalate: 0, transfer: 0 };
    for (const k of ['save', 'escalate', 'transfer']) document.getElementById(`sim-btn-${k}`)!.addEventListener('click', () => counts[k]++);
    adapter = new ConfigurableDomAdapter(DMB, document);
  });
  afterEach(() => {
    interceptor?.detachAll();
    vi.useRealTimers();
  });

  function setup(over: Partial<InterceptorHooks>) {
    const hooks: InterceptorHooks = {
      matchAction: (t) => adapter.matchAction(t),
      isIntercepted: (k) => k !== 'save',
      mode: () => 'blocking',
      decide: () => ({ allowed: false }),
      onBlocked: vi.fn(),
      onAllowed: vi.fn(),
      onObserved: vi.fn(),
      ...over,
    };
    interceptor = new ActionInterceptor(hooks);
    interceptor.attach(window);
    return hooks;
  }

  it('bloque une escalade non conforme', () => {
    const h = setup({});
    document.getElementById('sim-btn-escalate')!.click();
    vi.runAllTimers();
    expect(counts.escalate).toBe(0);
    expect(h.onBlocked).toHaveBeenCalledOnce();
  });

  it('autorise une escalade conforme une seule fois (pas de double soumission)', () => {
    const h = setup({ decide: () => ({ allowed: true }) });
    const btn = document.getElementById('sim-btn-escalate')!;
    btn.click();
    btn.click(); // double clic pendant le traitement
    vi.runAllTimers();
    expect(counts.escalate).toBe(1);
    expect(h.onAllowed).toHaveBeenCalledOnce();
    btn.click();
    vi.runAllTimers();
    expect(counts.escalate).toBe(2);
  });

  it('ne bloque jamais la sauvegarde', () => {
    const h = setup({});
    document.getElementById('sim-btn-save')!.click();
    expect(counts.save).toBe(1);
    expect(h.onBlocked).not.toHaveBeenCalled();
  });

  it('mode observation : évalue mais laisse passer', () => {
    const h = setup({ mode: () => 'observation' });
    document.getElementById('sim-btn-transfer')!.click();
    expect(counts.transfer).toBe(1);
    expect(h.onObserved).toHaveBeenCalledWith('transfer', { allowed: false });
  });

  it('rejoue l\'action après correction (relance du contrôle) une seule fois', () => {
    let retry: () => void = () => {};
    setup({ onBlocked: (_k, r) => (retry = r) });
    document.getElementById('sim-btn-escalate')!.click();
    vi.runAllTimers();
    expect(counts.escalate).toBe(0);
    retry();
    retry();
    vi.runAllTimers();
    expect(counts.escalate).toBe(1);
  });

  it('erreur interne : ne bloque pas le technicien', () => {
    setup({ decide: () => { throw new Error('boom'); } });
    document.getElementById('sim-btn-escalate')!.click();
    vi.runAllTimers();
    expect(counts.escalate).toBe(1);
  });
});
