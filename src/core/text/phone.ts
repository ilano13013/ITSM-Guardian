/**
 * Contrôle de vraisemblance d'un numéro de rappel.
 * Ne vérifie JAMAIS que le numéro appartient réellement à l'utilisateur et
 * n'invente jamais de numéro : seul le format apparent est analysé.
 */
import { safeRegex } from './normalize';

export interface PhonePolicy {
  allowFrench: boolean;
  allowInternational: boolean;
  allowInternalExtensions: boolean;
  internalExtensionPattern: string;
}

export type PhoneVerdict =
  | { status: 'valid'; kind: 'fr' | 'intl' | 'extension'; normalized: string; reasons: string[] }
  | { status: 'suspicious'; kind: 'fr' | 'intl' | 'extension' | 'unknown'; normalized: string; reasons: string[] }
  | { status: 'invalid'; normalized: string; reasons: string[] }
  | { status: 'empty'; normalized: ''; reasons: string[] };

const FICTITIOUS_SEQUENCES = ['0123456789', '1234567890', '0102030405', '0612345678', '0601020304', '0987654321'];

function isFictitious(digits: string): string | null {
  const national = digits.startsWith('33') && digits.length === 11 ? '0' + digits.slice(2) : digits;
  if (/^(\d)\1+$/.test(national.replace(/^0/, ''))) return 'Numéro composé d\'un chiffre répété.';
  if (/^0\d(0{8}|1{8}|9{8})$/.test(national)) return 'Numéro manifestement fictif (suite de chiffres identiques).';
  if (FICTITIOUS_SEQUENCES.includes(national)) return 'Numéro ressemblant à une valeur de test ou fictive.';
  if (/(\d)\1{6,}/.test(national)) return 'Suite de chiffres identiques peu vraisemblable.';
  return null;
}

export function assessPhone(raw: string | null | undefined, policy: PhonePolicy): PhoneVerdict {
  const value = (raw ?? '').trim();
  if (!value) return { status: 'empty', normalized: '', reasons: ['Aucun numéro de rappel renseigné.'] };

  // Les lettres (hors « poste »/« ext ») indiquent une valeur non téléphonique.
  const withoutExt = value.replace(/\b(poste|ext\.?|extension|p\.)\s*\d+$/i, '').trim();
  if (/[a-z]{3,}/i.test(withoutExt.replace(/^(tel|tél|mobile|portable|fixe)\s*[:.]?/i, ''))) {
    return { status: 'invalid', normalized: '', reasons: ['La valeur saisie ne ressemble pas à un numéro de téléphone.'] };
  }
  if (/[^\d\s.+()\-/:a-zé]/i.test(value)) {
    return { status: 'invalid', normalized: '', reasons: ['Caractères inattendus dans le numéro.'] };
  }

  const hasPlus = /^\s*(?:[a-zé]+\s*[:.]?\s*)?\+/i.test(value) || /^\s*00/.test(withoutExt);
  let digits = withoutExt.replace(/\D/g, '');
  if (/^00/.test(digits)) digits = digits.slice(2);

  const fake = isFictitious(digits);

  // Poste interne.
  if (!hasPlus && policy.allowInternalExtensions) {
    const re = safeRegex(policy.internalExtensionPattern, '');
    if (re && re.test(digits)) {
      return { status: 'valid', kind: 'extension', normalized: digits, reasons: [] };
    }
  }

  // Numéro français national : 0X XX XX XX XX (X ≠ 0).
  if (!hasPlus && /^0[1-9]\d{8}$/.test(digits)) {
    if (!policy.allowFrench) return { status: 'invalid', normalized: digits, reasons: ['Numéros français non autorisés par la politique client.'] };
    if (fake) return { status: 'suspicious', kind: 'fr', normalized: digits, reasons: [fake] };
    return { status: 'valid', kind: 'fr', normalized: digits, reasons: [] };
  }

  // Format international (+33…, +32…, 0033…).
  if (hasPlus) {
    if (digits.startsWith('33')) {
      if (!/^33[1-9]\d{8}$/.test(digits)) {
        return { status: 'invalid', normalized: digits, reasons: ['Numéro français au format international incorrect (+33 suivi de 9 chiffres attendu).'] };
      }
      if (!policy.allowFrench) return { status: 'invalid', normalized: digits, reasons: ['Numéros français non autorisés par la politique client.'] };
      if (fake) return { status: 'suspicious', kind: 'fr', normalized: digits, reasons: [fake] };
      return { status: 'valid', kind: 'fr', normalized: '+' + digits, reasons: [] };
    }
    if (!policy.allowInternational) return { status: 'invalid', normalized: digits, reasons: ['Numéros internationaux non autorisés par la politique client.'] };
    if (digits.length < 8 || digits.length > 15) {
      return { status: 'invalid', normalized: digits, reasons: ['Longueur incompatible avec un numéro international (8 à 15 chiffres).'] };
    }
    if (fake) return { status: 'suspicious', kind: 'intl', normalized: digits, reasons: [fake] };
    return { status: 'valid', kind: 'intl', normalized: '+' + digits, reasons: [] };
  }

  if (digits.length < 4) return { status: 'invalid', normalized: digits, reasons: ['Numéro trop court.'] };
  if (/^\d{4,5}$/.test(digits)) {
    return {
      status: 'suspicious',
      kind: 'extension',
      normalized: digits,
      reasons: ['Format de poste interne : non autorisé par défaut, à confirmer avec la politique client.'],
    };
  }
  if (digits.length === 9 && /^[1-9]/.test(digits)) {
    return { status: 'suspicious', kind: 'fr', normalized: digits, reasons: ['Le zéro initial semble manquer.'] };
  }
  return { status: 'invalid', normalized: digits, reasons: ['Format de numéro non reconnu (français ou international attendu).'] };
}
