# Stratégie de tests

| Niveau | Outil | Ce qui est couvert | Commande |
|---|---|---|---|
| Base de données (sécurité) | SQL + `psql` | Isolation entre entreprises, escalade de droits, limites de plan, licences, audit immuable, support, RPC admin, contrôles structurels, **bibliothèque, glossaire, traductions, crédits IA (quota, plafond, remboursement, expiration, suspension), duplication** | `bash scripts/test-db.sh` |
| Logique métier | Vitest (`packages/core`) | Totaux (miroir du SQL), schémas Zod, messages d'erreur, formats, **glossaire/pipeline de traduction (faux LLM), client Groq (faux `fetch`, repli, erreurs)** | `npm test -w @devispro/core` |
| Types | `tsc --noEmit` | Les 3 paquets + 2 applications | `npm run typecheck` |
| Lint | ESLint (Next) | Règles Next/TypeScript | `npm run lint` |
| Navigateur (fumée) | Playwright | Redirections sans session, validation client, en-têtes de sécurité, anti « open redirect », `/api/translate` sans session → 401 JSON, `/catalogue` protégé, pas de défilement horizontal mobile, back-office inaccessible sans session | `npm run e2e -w @devispro/web` (après `npm run build`) |
| Navigateur (simulé) | Playwright + faux Supabase | La fiche chantier dans un vrai Chromium avec une session et des données FAUSSES (`apps/web/e2e/mock/`) : photo unique (réduite à ≤ 1280 px et ≤ 300 000 car., remplacement sans doublon, retrait confirmé, fichier non image refusé), journal, réserves ; avenants (page, création, suivi en % sur la fiche chantier, impression) ; PDF à envoyer (devis, avenant, facture : fichier réellement généré puis relu avec `pdftotext`, pagination d'un long devis) ; éditeur de devis : métré (mesures + déduction → quantité et détail enregistrés, effacé si on corrige à la main), import collé depuis Excel, export CSV (cellule `=` neutralisée), devis accepté verrouillé. **Ne prouve rien sur la base** (droits, RLS, contraintes : tests SQL) | `npm run e2e:mock -w @devispro/web` (construit l'application contre le faux serveur ; écrase `.next`, relancer `npm run build` ensuite pour un build normal) |

## Comment fonctionnent les e2e simulés
- `e2e/mock/server.cjs` : faux Supabase HTTP en mémoire (`localhost:54399`) : auth minimale (`/auth/v1/user`), tables PostgREST (filtres `eq/in/is/not…`, POST/PATCH/DELETE), clé primaire de `project_images`. Le serveur Next et le navigateur lui parlent comme à un vrai projet, avec le même état.
- Session : cookie `sb-localhost-auth-token` au format `@supabase/ssr` avec un faux JWT HS256 (le client interroge alors `/auth/v1/user`, qui répond).
- `bypassCSP` dans la configuration : la CSP n'autorise que `https://<hôte Supabase>` ; elle est vérifiée par les tests de fumée.
- Mutations vérifiées : en neutralisant `isSafeProjectImage`, le test de la photo échoue (575 251 > 300 000 caractères) ; en retirant l'apostrophe de `exportQuoteCsv`, le test d'export échoue.
- Les tests attendent l'hydratation (`waitHydrated`) avant de cliquer : un clic sur du HTML serveur non encore interactif serait perdu.

## Garde-fous de sécurité et d'architecture
- `npm run check:security` · `npm run check:architecture` · `npm run check:bundle` (après un build) — chacun a été validé en y plantant volontairement des fautes.
- SQL : `security_baseline.sql` (listes exactes de droits ; 8 mutations de droits détectées).
- Navigateur : CSP à nonce (pas de `'unsafe-inline'` pour les scripts, nonce différent par requête, hydratation sans violation), refus `/\hôte`, en-têtes COOP/CORP.

## Ce qui n'est PAS encore testé automatiquement
- **Éditeur de devis** (`components/quotes/quote-editor.tsx` et `editor/*`) : aucun test de composant ni e2e connecté à un vrai Supabase ; les opérations sur les lignes (ordre, copie, nombres) sont, elles, testées dans `packages/core`.
- **API Groq réelle** : jamais appelée depuis l'environnement de construction ; essai manuel avec une vraie clé requis.
- **Concurrence de `ai_consume`** (deux traductions simultanées au dernier crédit) : verrou consultatif en place mais test séquentiel seulement.
- **Parcours connectés** (inscription → entreprise → client → devis → PDF) : nécessitent un projet Supabase de dev. À ajouter en phase 1.5 avec des utilisateurs de test créés via l'API d'administration (clé `service_role` uniquement dans la CI, jamais dans le code de l'application).
- **MFA du back-office** : à tester manuellement la première fois (QR code, code à 6 chiffres), puis e2e avec un secret TOTP de test.
- **Realtime** (support) : vérification manuelle à deux navigateurs.
- **Les tests SQL tournent sur un Postgres nu avec des simulations de `auth.uid()`/`auth.jwt()`** : les rejouer sur le projet Supabase `dev` après le premier `db push`.

## Règles
1. Tout changement de droits, de policy ou de trigger ⇒ un test SQL dans le même commit.
2. Un test de sécurité qui échoue n'est **jamais** supprimé ni affaibli : on corrige la cause.
3. Les valeurs de `computeTotals` et du trigger SQL doivent rester identiques : si l'un change, l'autre et ses tests aussi.
4. Mutation : pour vérifier qu'un test détecte bien une faille, la réintroduire volontairement dans une base jetable (méthode utilisée pour valider la suite actuelle).
