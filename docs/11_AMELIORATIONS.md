# Améliorations — livrées et proposées

## Livrées dans cette version
| Fonction | Détail |
|---|---|
| **Dupliquer un devis** | Depuis la liste ou l'éditeur. RPC `duplicate_quote` en `SECURITY INVOKER` : respecte la RLS, les limites du plan, la numérotation et les triggers ; la copie est toujours un **brouillon** avec un nouveau numéro. Titre « … (copie) ». |
| **Bibliothèque d'articles** (menu *Articles*) | Création/édition/suppression, catégorie, désignation anglaise facultative. Anti-doublons (index unique), plafond de lignes par entreprise (trigger). |
| **Enregistrer une ligne dans la bibliothèque** | Bouton par ligne + « Enregistrer N ligne(s) en bibliothèque » pour les lignes pas encore connues. Saisie assistée (datalist) depuis la bibliothèque. |
| **Traduction EN complète** | Voir `10_TRADUCTION_IA.md`. Relecture, glossaire maison, impression A4 `?lang=en`. |
| **Groq corrigé** | Nouveau modèle, repli, clé serveur. |
| Dupliquer une ligne · monter/descendre · renumérotation | Gain de temps en saisie. |
| **Durcissement sécurité** | Build refusé si une clé privilégiée est dans une variable publique ; CSP à nonce ; cookies/redirections/en-têtes renforcés ; migration `0004` ; droits figés par test ; scans automatiques (secrets, architecture, code navigateur). Voir `12_SECURITE_CLES_ET_DONNEES.md`. |
| **Éditeur de devis restructuré** | Composant de 700 lignes découpé en modules (affichage, file d'écriture, logique pure testée dans `core`). |
| **Modèles de devis** (menu *Modèles*) | 15 modèles par métier (gros œuvre, électricité, plomberie, finitions) intégrés au code (`packages/core/src/templates`) : structure sans prix, les prix sont repris de la bibliothèque de l'entreprise quand la désignation existe. « Enregistrer comme modèle » depuis un devis (RPC `save_quote_as_template`). |
| **Taux de main d'œuvre** (Articles › Main d'œuvre) | Métier + heure/jour + taux, par entreprise (`labor_rates`). Le taux est copié dans le sous-détail : le modifier ne change pas un devis déjà établi. |
| **Détail du prix d'une ligne** | Matériaux + main d'œuvre + matériel + divers → déboursé sec → frais généraux → marge → prix unitaire (`packages/core/src/pricing.ts`, arithmétique en centimes). Stocké dans `quote_items.breakdown` (JSON borné) ; la base ne lit que `unit_price` : le calcul des totaux est inchangé. Saisir un prix à la main retire le détail de la ligne. |
| **Suivi de chantier** (menu *Chantiers*) | Un devis accepté devient un chantier en un geste (bouton dans le devis ou page *Chantiers*). **Avancement** ligne par ligne (0/25/50/75/100 % ou valeur libre, enregistré instantanément), **dépenses** réelles par nature (matériaux, main d'œuvre, matériel, divers) avec saisie rapide et calcul « ouvrier × jours » depuis les taux enregistrés, **bilan** : marché HT, réalisé HT, dépensé, marge à date, et comparaison prévu/dépensé par nature quand les lignes ont un détail de prix. Migration `0006` (`projects`, `item_progress`, `project_expenses`) ; un devis ne peut pas quitter « accepté » tant que son chantier existe (`project_exists`) ; calculs purs et testés dans `packages/core/src/project.ts` (aucune vue SQL, aucune valeur dérivée stockée). Les montants du bilan sont **hors taxes**. |
| **Main d'œuvre isolée des articles** | Une ligne de devis est un *article* ou de la *main d'œuvre*. La main d'œuvre est présentée à part (devis, impression, chantier) et se saisit au choix **à montant fixe** (quantité × prix) ou **en pourcentage** du total des articles, avant remise. Remise et TVA s'appliquent ensuite sur l'ensemble. Migration `0009` ; `computeTotals` (TS) et `compute_quote_totals` (SQL) restent identiques (cas rejoués dans `supabase/tests/labor_lines.sql`). |
| **Factures, acomptes et encaissements** (menu *Factures*, bouton *Facturation* d'un devis accepté) | Échéancier libre : chaque tranche est un **pourcentage** du devis, un **montant fixe** ou le **solde** ; émise, elle devient une facture numérotée `FAC-AAAA-NNNN`, figée, imprimable (logo, couleur, situation du devis, paiements reçus). Encaissements enregistrés à la main : espèces, Mobile Money (opérateur + n° de transaction), virement, chèque ; jamais au-delà de la facture. États : planifiée, à encaisser, partiellement payée, payée, en retard, annulée. Somme des tranches ≤ devis, TVA répartie au centime (le solde absorbe l'arrondi). Migration `0010` ; un devis facturé ne peut ni quitter « accepté » ni être supprimé. |
| Partage WhatsApp | Texte prêt à envoyer (numéro, titre, total) via `wa.me` ; aucun lien privé exposé. |

## Propositions (non faites — à arbitrer)
Classées par rapport valeur/effort. Aucune estimation de durée, comme convenu.

**Valeur forte**
1. **Lien de consultation client + acceptation en ligne** (jeton à usage limité, expiration, journal). Le client voit le devis, l'accepte ou le refuse ; statut mis à jour. *Décision produit requise : durée de validité du lien, preuve d'acceptation.*
2. **Paiement des abonnements** (Mobile Money / carte) via webhook signé → seul endroit où `service_role` sera nécessaire (secret serveur). *Fournisseur de paiement à choisir.*
3. **PDF généré côté serveur** (fichier à envoyer par WhatsApp/e-mail sans passer par « Imprimer »). *L'impression personnalisable est faite (voir ci-dessous) ; reste la génération d'un fichier serveur avec `@react-pdf/renderer`.*
4. **Paiement en ligne et rapprochement automatique** des encaissements Mobile Money (aujourd'hui saisis à la main). *Opérateur / agrégateur à choisir.* (Factures, acomptes et saisie des paiements : faits.)
5. **Mode hors-ligne (PWA)** : saisie de devis sans réseau, synchronisation ensuite — décisif pour les chantiers mal couverts.

**Valeur moyenne**
6. Sections/lots avec sous-totaux (les modèles de devis sont faits).
7. Import CSV/Excel de la bibliothèque et export des devis.
8. Rappels (devis envoyés sans réponse, validité qui expire) par e-mail/WhatsApp.
9. Tableau de bord : taux d'acceptation, CA par client, devis à relancer.
10. Historique des versions d'un devis et comparaison.
11. Autres langues de traduction (portugais pour la Guinée-Bissau/Cap-Vert, etc.).
12. Journal d'activité visible par le propriétaire de l'entreprise.

**Qualité / exploitation**
13. Parcours connectés en e2e avec un projet Supabase `dev` (voir `07_TESTS.md`) — notamment l'éditeur de devis.
14. Sentry, sauvegardes testées, icônes PWA. *(CSP à nonce : faite, voir `12_SECURITE_CLES_ET_DONNEES.md`.)*
15. Épingler les actions GitHub sur un SHA ; export/suppression complète des données d'une entreprise (obligations légales) ; test d'intrusion externe avant un lancement large.
16. Mesure de performance sur appareil réel (Android d'entrée de gamme, 3G).

## Impression personnalisable (faite)
- 5 modèles : **classique**, **moderne**, **minimal**, **élégant**, **compact** ; choix par devis (barre d'outils) et modèle par défaut de l'entreprise.
- Identité : logo (redimensionné côté navigateur, PNG/JPEG/WebP seulement), couleur d'accent (texte toujours lisible), coordonnées, n° fiscal/RCCM, modalités de paiement, pied de page.
- Options : montant en lettres (FR/EN), zone de signature, annexe « décomposition des prix » (désactivée par défaut : elle montre coûts et marge au client).
- Pagination A4 avec en-tête de tableau répété et numéros de page (Chrome/Edge ≥ 131 pour les numéros ; sinon l'impression reste correcte, sans numéros).
- Écriture réservée aux rôles owner/admin (RLS + droits par colonne, voir `supabase/tests/company_profile.sql`).
