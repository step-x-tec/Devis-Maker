# Fluidité et performance

Objectif : une application qui paraît **instantanée sur un téléphone d'entrée de gamme et une connexion 3G/4G instable**. La fluidité n'est pas une couche ajoutée à la fin : elle découle des choix ci-dessous, déjà appliqués dans le code.

## Principes appliqués

| Principe | Mise en œuvre dans le code |
|---|---|
| **Jamais d'écran blanc** | `loading.tsx` (squelettes) pour chaque section ; le tableau de bord diffuse ses blocs au fil de l'eau (`Suspense`) |
| **Interface optimiste** | Création / modification / suppression de clients : la liste change avant la réponse du serveur, retour arrière automatique en cas d'erreur (`apps/web/src/lib/queries.ts`) |
| **Identifiants générés côté client** | `crypto.randomUUID()` + droit `INSERT (id…)` en base : l'objet existe immédiatement, sans attendre un aller-retour (prérequis du hors-ligne) |
| **Enregistrement automatique** | Éditeur de devis : anti-rebond 600 ms, file d'écriture **par ligne** (jamais d'UPDATE avant la fin de l'INSERT), vidage forcé en quittant la page, indicateur « Enregistrement… / Enregistré / Non enregistré » |
| **Totaux instantanés** | `computeTotals` (arithmétique entière, miroir du trigger SQL, testé) affiche le total à chaque frappe sans réseau ; la base reste l'autorité |
| **Peu de JavaScript** | 103 Ko partagés ; 106 à 210 Ko au premier chargement selon la page (mesuré au `next build`, voir ci-dessous) ; aucune bibliothèque de formulaires, de dates ni de graphiques |
| **Aucune police à télécharger** | Pile de polices système (rendu immédiat, 0 requête) |
| **Données déjà là au premier affichage** | Les pages serveur récupèrent les données et les passent en `initialData` à TanStack Query : pas de second chargement |
| **Cache intelligent** | `staleTime` 30 s : naviguer entre Clients et Devis ne re-télécharge pas |
| **Navigation anticipée** | `next/link` précharge les pages visibles ; `@view-transition` pour des transitions douces |
| **Recherche sans à-coup** | `useDeferredValue` : la saisie reste fluide même avec des milliers de lignes |
| **Temps réel ciblé** | Realtime uniquement sur le support (messages d'une conversation, inbox admin) |
| **Mobile d'abord** | Barre d'onglets en bas, cibles tactiles ≥ 44 px, champs ≥ 16 px (pas de zoom iOS), `100dvh`, zones sûres (`safe-area`) |
| **Conventions téléphone** | Navigation : 4 onglets (Accueil, Devis, Chantiers, Factures) + « Plus » (autres écrans, entreprise, compte) dans `components/mobile-nav.tsx` ; liste unique des écrans dans `components/nav-items.ts`. Boîtes de dialogue = feuille ancrée en bas (`max-sm:` dans `packages/ui/src/overlays.tsx`). Éditeur de devis : total TTC toujours visible (`MobileTotalBar`), barre d'actions défilante, champs de ligne nommés. Listes : cartes sans coupure de texte, pastilles `whitespace-nowrap`. Tout nouvel écran : pas de défilement horizontal à 390 px, champs `text-base sm:text-sm`, cibles ≥ 40 px |
| **Accessibilité** | `<dialog>` natif (focus piégé, Échap), `aria-live`, `aria-current`, `prefers-reduced-motion`, mode sombre automatique |

## Poids mesuré (build de production, premier chargement)

| Page | JS au premier chargement (tailles gzip affichées par Next) |
|---|---|
| Connexion / inscription | ~196 Ko |
| Accueil (dashboard) | 108 Ko |
| Clients | 206 Ko |
| Devis (liste / éditeur) | 209–210 Ko |
| Impression d'un devis | 106 Ko |
| Support | 204 Ko |

Mesures issues de `next build` (Next.js 15.5), à titre de référence — pas un test de performance réel sur appareil. Un budget à ne pas dépasser est proposé plus bas.

## Budgets (à faire respecter en CI dès la phase 1.5)

- JS premier chargement par page : **≤ 250 Ko** (gzip).
- Largest Contentful Paint : **≤ 2,5 s** sur « Slow 4G, mobile milieu de gamme » (Lighthouse CI).
- Interaction to Next Paint : **≤ 200 ms**.
- Aucune requête bloquante vers un tiers au chargement.

## À mesurer sur de vrais appareils (non fait à ce stade)
1. Lighthouse mobile sur staging (Slow 4G) pour `/login`, `/dashboard`, `/devis/[id]`.
2. Un téléphone Android d'entrée de gamme réel, sur réseau réel (Lomé, Cotonou, Abidjan…).
3. Taille réelle des listes : à partir de ~1 000 devis, passer à la pagination par curseur (la limite PostgREST par défaut est 1 000 lignes).

## Prochaines améliorations de fluidité (feuille de route)
- Hors ligne (PWA + file d'écriture IndexedDB) — les UUID client sont déjà prêts.
- Pagination par curseur et virtualisation des longues listes.
- PDF généré côté serveur (React-PDF) avec mise en cache.
- CSP à nonce (supprime `'unsafe-inline'` sur les scripts).
- Images optimisées (logo, cachet) via Storage + `next/image`.
