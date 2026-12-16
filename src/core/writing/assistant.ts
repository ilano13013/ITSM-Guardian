/**
 * Assistant rédactionnel déterministe (MVP, sans modèle de langage).
 *
 * Transformations réellement appliquées :
 *  - développement des abréviations et du jargon courant (« user », « pb », « reboot ») ;
 *  - reformulation des tournures familières fréquentes (« arrive plus à », « marche pas ») ;
 *  - correction d'un dictionnaire de fautes fréquentes et des accents usuels ;
 *  - casse des noms de produits (Outlook, VPN, Teams…) ;
 *  - ponctuation, majuscules, espaces, suppression des répétitions ;
 *  - mise en forme des tâches (liste) et structuration de l'analyse.
 *
 * Limites : pas de compréhension sémantique, pas de correction grammaticale
 * générale. Aucune information n'est ajoutée : seules des reformulations de ce
 * qui a été saisi sont proposées. Toute suggestion est prévisualisée et validée
 * par le technicien avant insertion.
 */
import { normalize } from '../text/normalize';
import { detectTopics } from '../compliance/analyzers';

export interface RewriteResult {
  original: string;
  suggestion: string;
  changes: string[];
  changed: boolean;
}

type Rule = [RegExp, string | ((...m: string[]) => string), string];

/** Tournures familières → formulations professionnelles (ordre significatif). */
const PHRASE_RULES: Rule[] = [
  [/\b(?:l'|le |la )?(?:user|utilisateur|utilisatrice|util|usr|client)\s+(?:n')?(?:arrive|parvient|réussit|reussit)\s+(?:plus|pas)\s+(?:a|à)\b/gi, "l'utilisateur indique ne plus parvenir à", 'Reformulation professionnelle'],
  [/\b(?:l'|le |la )?(?:user|utilisateur|utilisatrice|util|usr)\s+(?:n')?(?:peut|peux)\s+(?:plus|pas)\b/gi, "l'utilisateur indique ne plus pouvoir", 'Reformulation professionnelle'],
  [/\b(?:l'|le |la )?(?:user|utilisateur|utilisatrice|util|usr)\s+(?:veut|voudrait)\b/gi, "l'utilisateur souhaite", 'Reformulation professionnelle'],
  [/\b(?:l'|le |la )?(?:user|util|usr)\b/gi, "l'utilisateur", 'Abréviation développée'],
  [/\s*,?\s*(?:mais|et)\s+(?:ça|ca|sa)?\s*(?:ne\s+)?(?:marche|fonctionne)\s+(?:toujours\s+)?(?:pas|plus)\b/gi, ', mais le dysfonctionnement persiste', 'Reformulation professionnelle'],
  [/\b(?:ça|ca|sa)\s+(?:ne\s+)?(?:marche|fonctionne)\s+(?:pas|plus)\b/gi, 'le dysfonctionnement persiste', 'Reformulation professionnelle'],
  [/\b(?:ne\s+)?marche\s+plus\b/gi, 'ne fonctionne plus', 'Reformulation professionnelle'],
  [/\b(?:ne\s+)?marche\s+pas\b/gi, 'ne fonctionne pas', 'Reformulation professionnelle'],
  [/\s*,?\s*\b(?:reboot|redémarrage|redemarrage|redémarré|redemarre)\s+(?:du\s+)?(?:pc|poste)?\s*(?:fait|effectué|effectue|ok|réalisé|realise)\b/gi, '. Un redémarrage du poste a été effectué', 'Reformulation professionnelle'],
  [/\b(?:reboot|rebooté|reboote)\b/gi, 'redémarrage', 'Jargon remplacé'],
  [/\bplant(?:e|é)\b/gi, 'se bloque', 'Reformulation professionnelle'],
  [/\b(?:est\s+)?(?:hs|h\.s\.)\b/gi, 'est hors service', 'Abréviation développée'],
];

/** Abréviations et jargon (mots isolés). */
const ABBREVIATIONS: Record<string, string> = {
  pb: 'problème', pbs: 'problèmes', pbm: 'problème', pc: 'poste', mdp: 'mot de passe', tel: 'téléphone', tél: 'téléphone',
  svp: "s'il vous plaît", stp: "s'il te plaît", rdv: 'rendez-vous', tjrs: 'toujours', tjs: 'toujours', qd: 'quand', qq: 'quelques',
  pr: 'pour', ds: 'dans', bcp: 'beaucoup', msg: 'message', dc: 'donc', ss: 'sans', ac: 'avec', avc: 'avec', infos: 'informations',
  info: 'information', appli: 'application', applis: 'applications', config: 'configuration', param: 'paramètre', params: 'paramètres',
  dossier_partage: 'dossier partagé', bal: 'boîte aux lettres', maj: 'mise à jour', ras: 'rien à signaler', vérif: 'vérification',
  verif: 'vérification', vérifs: 'vérifications', verifs: 'vérifications', ajd: "aujourd'hui", auj: "aujourd'hui",
};

/** Fautes fréquentes et accents manquants. */
const SPELLING: Record<string, string> = {
  probleme: 'problème', etage: 'étage', etages: 'étages', problemes: 'problèmes', deja: 'déjà', apres: 'après', tres: 'très', ecran: 'écran', ecrans: 'écrans',
  acces: 'accès', reseau: 'réseau', demarrer: 'démarrer', demarre: 'démarre', demarrage: 'démarrage', redemarrer: 'redémarrer',
  redemarrage: 'redémarrage', reinstaller: 'réinstaller', verifier: 'vérifier', verification: 'vérification', verifications: 'vérifications',
  effectue: 'effectué', realise: 'réalisé', etait: 'était', ete: 'été', meme: 'même', systeme: 'système', telephone: 'téléphone',
  repertoire: 'répertoire', securite: 'sécurité', mise_a_jour: 'mise à jour', recu: 'reçu', recus: 'reçus', reponse: 'réponse',
  connection: 'connexion', conection: 'connexion', conexion: 'connexion', imprimente: 'imprimante', imprimantes: 'imprimantes',
  probléme: 'problème', fonctionnalitée: 'fonctionnalité', ordinnateur: 'ordinateur', ordinateurr: 'ordinateur', bloqué: 'bloqué',
  erreure: 'erreur', messsage: 'message', mesage: 'message', depui: 'depuis', aprés: 'après', télétravaille: 'télétravail',
  teletravail: 'télétravail', identifiant: 'identifiant', reinitialiser: 'réinitialiser', reinitialisation: 'réinitialisation',
  desinstaller: 'désinstaller', desinstallation: 'désinstallation', deconnecte: 'déconnecté', deconnexion: 'déconnexion',
};

/** Casse des produits et termes techniques. */
const PROPER_NOUNS: Record<string, string> = {
  outlook: 'Outlook', teams: 'Teams', excel: 'Excel', word: 'Word', powerpoint: 'PowerPoint', onedrive: 'OneDrive',
  sharepoint: 'SharePoint', windows: 'Windows', office: 'Office', vpn: 'VPN', wifi: 'Wi-Fi', 'wi-fi': 'Wi-Fi', visio: 'Visio',
  easyvista: 'EasyVista', forticlient: 'FortiClient', globalprotect: 'GlobalProtect', anyconnect: 'AnyConnect', citrix: 'Citrix',
  sap: 'SAP', autocad: 'AutoCAD', acrobat: 'Acrobat', chrome: 'Chrome', edge: 'Edge', firefox: 'Firefox', ad: 'AD',
  iphone: 'iPhone', android: 'Android', ipad: 'iPad', usb: 'USB', ip: 'IP', dns: 'DNS', dhcp: 'DHCP', gpo: 'GPO', pdf: 'PDF',
};

function applyWordMap(text: string, map: Record<string, string>, label: string, changes: Set<string>): string {
  return text.replace(/[\p{L}\p{N}_'-]+/gu, (word) => {
    const lower = word.toLowerCase();
    const repl = map[lower];
    if (!repl || repl === word) return word;
    changes.add(label);
    // Conserver une majuscule initiale si présente (sauf noms propres déjà normés).
    if (map === PROPER_NOUNS) return repl;
    return /^[A-ZÉÈÀ]/.test(word) && !/^[A-Z]{2,}$/.test(word) ? repl.charAt(0).toUpperCase() + repl.slice(1) : repl;
  });
}

/** « a » suivi d'un infinitif → « à » (« arrive a ouvrir » → « à ouvrir »). */
function fixPrepositionA(text: string, changes: Set<string>): string {
  return text.replace(/\b([Aa]) (?=(?:[a-zéèêàâîôû]+(?:er|ir|re|oir))\b)/g, (m, a: string, offset: number, full: string) => {
    const before = full.slice(Math.max(0, offset - 12), offset).toLowerCase();
    if (/\b(il|elle|on|qui|cela|ça|ca|y)\s*$/.test(before)) return m; // « il a ouvert », « il y a »
    changes.add('Accentuation (« à »)');
    return (a === 'A' ? 'À' : 'à') + ' ';
  });
}

function removeRepetitions(text: string, changes: Set<string>): string {
  // Mots répétés consécutifs.
  let out = text.replace(/\b([\p{L}]{2,})(\s+\1\b)+/giu, (_m, w: string) => {
    changes.add('Répétitions supprimées');
    return w;
  });
  // Phrases dupliquées.
  const sentences = out.split(/(?<=[.!?])\s+/);
  const seen = new Set<string>();
  const kept = sentences.filter((s) => {
    const k = normalize(s);
    if (!k) return false;
    if (seen.has(k)) {
      changes.add('Répétitions supprimées');
      return false;
    }
    seen.add(k);
    return true;
  });
  out = kept.join(' ');
  return out;
}

function fixPunctuation(text: string, changes: Set<string>): string {
  let out = text
    .replace(/\s+([,.])/g, '$1')
    .replace(/([,.;:!?])(?=[^\s\d»)\]])/g, '$1 ')
    .replace(/\s*([;:!?])/g, ' $1')
    .replace(/\.{2,}/g, '.')
    .replace(/,\s*\./g, '.')
    .replace(/\.\s*,/g, ',')
    .replace(/^\s*[.,]\s*/, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  // Majuscule en début de phrase.
  out = out.replace(/(^|[.!?]\s+)([a-zéèêàâîôûç])/g, (_m, p: string, c: string) => p + c.toUpperCase());
  if (out && !/[.!?…:]$/.test(out)) out += '.';
  if (out !== text.trim()) changes.add('Ponctuation et majuscules');
  return out;
}

/** Reformulation professionnelle d'un texte libre (description, contexte…). */
export function rewriteProfessional(input: string): RewriteResult {
  const original = input ?? '';
  const changes = new Set<string>();
  const paragraphs = original.split(/\n{2,}/);
  const rewritten = paragraphs.map((para) => {
    let t = para.replace(/\s+/g, ' ').trim();
    if (!t) return '';
    for (const [re, repl, label] of PHRASE_RULES) {
      const before = t;
      t = t.replace(re, repl as string);
      if (t !== before) changes.add(label);
    }
    t = applyWordMap(t, ABBREVIATIONS, 'Abréviations développées', changes);
    t = applyWordMap(t, SPELLING, 'Orthographe et accents', changes);
    t = applyWordMap(t, PROPER_NOUNS, 'Noms de produits', changes);
    t = fixPrepositionA(t, changes);
    t = removeRepetitions(t, changes);
    t = fixPunctuation(t, changes);
    return t;
  });
  const suggestion = rewritten.filter(Boolean).join('\n\n');
  return { original, suggestion, changes: [...changes], changed: suggestion.trim() !== original.trim() };
}

/** Mise en forme des tâches en liste à puces, sans ajouter d'action. */
export function formatTasks(input: string): RewriteResult {
  const original = input ?? '';
  const changes = new Set<string>();
  const items = original
    .split(/\n|;|•|\s+-\s+|(?:,\s*)(?=(?:reboot|redémarr|redemarr|vérif|verif|test|contrôl|control|relanc|réinstall|reinstall|vid|purg|consult|collect)\w*)|\.\s+/i)
    .map((s) => s.replace(/^[\s\-*•\d.)]+/, '').trim())
    .filter((s) => s.length > 1);
  if (!items.length) return { original, suggestion: original, changes: [], changed: false };
  const lines = items.map((item) => {
    let t = item;
    for (const [re, repl, label] of PHRASE_RULES) {
      const b = t;
      t = t.replace(re, repl as string);
      if (t !== b) changes.add(label);
    }
    t = t.replace(/^\.\s*/, '');
    t = applyWordMap(t, ABBREVIATIONS, 'Abréviations développées', changes);
    t = applyWordMap(t, SPELLING, 'Orthographe et accents', changes);
    t = applyWordMap(t, PROPER_NOUNS, 'Noms de produits', changes);
    t = t.replace(/[.;,]+$/, '').trim();
    t = t.charAt(0).toUpperCase() + t.slice(1);
    return `- ${t}`;
  });
  const unique = [...new Set(lines)];
  if (unique.length !== lines.length) changes.add('Doublons supprimés');
  changes.add('Mise en forme en liste');
  const suggestion = unique.join('\n');
  return { original, suggestion, changes: [...changes], changed: suggestion.trim() !== original.trim() };
}

const ANALYSIS_SECTIONS: { label: string; re: RegExp }[] = [
  { label: 'Résultats des manipulations', re: /(n'a pas permis|a permis|sans succ[eè]s|sans effet|r[ée]sultat|ok\b|ko\b|fonctionne|persiste|toujours)/i },
  { label: 'Hypothèses et causes', re: /(hypoth[eè]se|cause|semble|probabl|origine|exclu|li[ée] [àa]|suspect)/i },
  { label: 'Éléments restant à investiguer', re: /(reste [àa]|[àa] investiguer|[àa] v[ée]rifier|n[ée]cessite|[àa] pr[ée]voir|escalad|transf[ée]r|N2|N3)/i },
];

/**
 * Structure l'analyse en rubriques à partir des phrases saisies.
 * Les phrases sont uniquement réparties, jamais inventées. Les rubriques sans
 * contenu sont signalées comme « [à compléter] » pour inviter le technicien à les renseigner.
 */
export function structureAnalysis(input: string, withPlaceholders = false): RewriteResult {
  const base = rewriteProfessional(input);
  const sentences = base.suggestion.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 2);
  const buckets = new Map<string, string[]>(ANALYSIS_SECTIONS.map((s) => [s.label, []]));
  const other: string[] = [];
  for (const s of sentences) {
    const sec = ANALYSIS_SECTIONS.find((x) => x.re.test(s));
    if (sec) buckets.get(sec.label)!.push(s);
    else other.push(s);
  }
  const parts: string[] = [];
  if (other.length) parts.push(`Situation actuelle :\n${other.map((s) => `- ${s}`).join('\n')}`);
  for (const sec of ANALYSIS_SECTIONS) {
    const content = buckets.get(sec.label)!;
    if (content.length) parts.push(`${sec.label} :\n${content.map((s) => `- ${s}`).join('\n')}`);
    else if (withPlaceholders) parts.push(`${sec.label} :\n- [à compléter]`);
  }
  const suggestion = parts.join('\n\n');
  return {
    original: input,
    suggestion,
    changes: [...base.changes, 'Structuration en rubriques'],
    changed: suggestion.trim() !== input.trim(),
  };
}

const SYMPTOM_PATTERNS: { re: RegExp; make: (m: RegExpMatchArray) => string }[] = [
  { re: /impossible d'(envoyer|ouvrir|imprimer|acc[ée]der|utiliser)([^.,;]{0,50})/i, make: (m) => `Impossible d'${m[1]}${m[2]}` },
  { re: /impossible de ([^.,;]{3,60})/i, make: (m) => `Impossible de ${m[1]}` },
  { re: /ne (?:plus )?(?:parvient|parvenir|arrive) (?:plus )?(?:[àa]) ([^.,;]{3,60}?)(?:\s+depuis|\s+car|\s+alors|[.,;]|$)/i, make: (m) => `Impossible ${/^[aeiouyéèh]/i.test(m[1]) ? "d'" : 'de '}${m[1]}` },
  { re: /ne (d[ée]marre|r[ée]pond|s'ouvre|s'allume|imprime|fonctionne) plus/i, make: (m) => `Ne ${m[1]} plus` },
  { re: /(message d'erreur|erreur)[^.]{0,40}/i, make: () => "Message d'erreur" },
  { re: /(lenteurs?|lent)/i, make: () => 'Lenteurs' },
  { re: /souhaite (installer|obtenir|acc[ée]der [àa]|disposer d'|cr[ée]er) ([^.,;]{3,50})/i, make: (m) => `Demande — ${m[1]} ${m[2]}` },
];

const TOPIC_LABELS: Record<string, string> = {
  Messagerie: 'Outlook',
  VPN: 'VPN',
  Impression: 'Impression',
  Réseau: 'Réseau',
  'Poste de travail': 'Poste de travail',
  Téléphonie: 'Téléphonie',
  'Compte et accès': 'Compte',
  Teams: 'Teams',
  Bureautique: 'Bureautique',
  'Partage de fichiers': 'Partage de fichiers',
};

/**
 * Propose un titre « Sujet — Symptôme » à partir de la description.
 * Retourne null si les informations sont insuffisantes (aucune invention).
 */
export function suggestTitle(description: string, preferredLabel?: string | null): string | null {
  const desc = (description ?? '').replace(/\s+/g, ' ').trim();
  if (desc.length < 10) return null;
  const pro = rewriteProfessional(desc).suggestion;
  const topics = detectTopics(pro);
  let label = preferredLabel ?? (topics[0] ? TOPIC_LABELS[topics[0]] ?? topics[0] : null);
  // Nom de produit explicitement cité (prioritaire s'il figure dans la description).
  const product = pro.match(/\b(Outlook|Teams|Excel|Word|PowerPoint|OneDrive|SharePoint|VPN|Visio|AutoCAD|SAP|Citrix|Acrobat)\b/);
  if (product && (!label || topics[0] === 'Bureautique' || topics[0] === 'Messagerie')) label = product[1];
  let symptom: string | null = null;
  for (const p of SYMPTOM_PATTERNS) {
    const m = pro.match(p.re);
    if (m) {
      symptom = p.make(m).replace(/\s+/g, ' ').trim();
      break;
    }
  }
  if (!symptom && !label) return null;
  if (symptom && label && new RegExp(`\\b${label}\\b`, 'i').test(symptom) && symptom.startsWith('Demande')) {
    return symptom.charAt(0).toUpperCase() + symptom.slice(1);
  }
  if (!symptom) return null;
  symptom = symptom.charAt(0).toUpperCase() + symptom.slice(1);
  if (label) {
    symptom = symptom.replace(new RegExp(`\\s+(?:sur |dans |d'|de |du |des |au |aux |à |a |le |la |les |l')?\\b${label}\\b`, 'i'), '').replace(/\s+(?:au|aux|du|de|sur|dans|à)$/i, '').trim();
    return `${label} — ${symptom}`.slice(0, 120);
  }
  return symptom.slice(0, 120);
}
