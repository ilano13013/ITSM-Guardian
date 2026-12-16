import { Card } from '@/ui/kit';
import { Wordmark } from '@/ui/Logo';

export function About() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="ITSM Guardian">
        <Wordmark />
        <p className="mt-3 text-sm">Plateforme intelligente de prévention des non-conformités ITSM. Version 0.1.0 — MVP local, sans serveur, sans abonnement, sans API IA payante.</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          <li>Moteur de conformité configurable par client (règles sans code, versionnées).</li>
          <li>Classification Incident/Demande heuristique (score heuristique, non statistique).</li>
          <li>Assistant de qualification et assistant rédactionnel déterministes (pas d'IA générative).</li>
          <li>Connecteur optionnel prévu pour un modèle local (Ollama) avec retour automatique au moteur de règles.</li>
        </ul>
      </Card>
      <Card title="Limites connues (à lire avant tout pilote)">
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li><strong>Blocage local et contournable</strong> : désactiver l'extension, utiliser un autre navigateur, l'API ou un autre poste permet d'escalader. Une validation côté workflow EasyVista ou serveur est nécessaire pour un contrôle incontournable.</li>
          <li><strong>Sélecteurs EasyVista non connus</strong> : la compatibilité avec l'EasyVista réel de Demathieu Bard nécessite une inspection autorisée et une association visuelle, puis une période d'observation.</li>
          <li>Iframes d'une autre origine et shadow roots fermés : inaccessibles.</li>
          <li>Les contrôles qualitatifs sont heuristiques : les doutes sont présentés « à confirmer », jamais comme des certitudes.</li>
          <li>La correction orthographique se limite à un dictionnaire de fautes fréquentes.</li>
          <li>Dérogations et validations managériales déclaratives, non authentifiées.</li>
          <li>La console locale n'est pas un contrôle d'accès sécurisé.</li>
          <li>Les statistiques sont locales à chaque navigateur (pas de consolidation multi-postes sans backend).</li>
        </ul>
      </Card>
    </div>
  );
}
