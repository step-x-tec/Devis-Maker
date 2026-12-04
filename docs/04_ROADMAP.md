# Feuille de route (par phases, sans estimation de durée)

Chaque phase se termine par : tests verts, déploiement sur `staging`, démonstration, puis la phase suivante.

Légende : ✅ construit et vérifié dans l'environnement de construction · 🟡 construit, **non testé contre un vrai projet Supabase** · ⬜ à faire.

## Phase 0 — Fondations
✅ Monorepo, TypeScript strict, lint/format, CI, migrations `0001`/`0002`, tests SQL.
🟡 Types de la base (écrits à la main ; régénérer après le premier `db push`).
⬜ Création des 3 projets Supabase, variables d'environnement, déploiement staging.
**Sortie :** une page connectée/déconnectée sur staging, tests SQL verts en CI **et rejoués sur le projet dev**.

## Phase 1 — Cœur du produit (MVP)
🟡 Inscription/connexion, création d'entreprise, clients (optimiste), devis + lignes avec enregistrement automatique, totaux instantanés, verrouillage des devis acceptés, impression navigateur.
✅ Impression personnalisable : 5 modèles, logo (data-URL validée), couleur, coordonnées, montant en lettres (`docs/11_AMELIORATIONS.md`).
⬜ Catalogue d'articles, PDF généré côté serveur (React-PDF), cachet (Storage `tenant_id/…` + policies), export JSON des données (présent dans Réglages ; export complet à étendre).
**Sortie :** un utilisateur crée et télécharge un devis PDF de bout en bout sur son téléphone.

## Phase 2 — Monétisation et administration
🟡 Application admin (domaine séparé, MFA), licences, activation côté client, limites de plan, suspension, tableau de bord, audit.
⬜ Paiement : choisir le prestataire, webhook signé, tests de rejeu et de signature invalide.
**Sortie :** vente et activation d'un plan sans intervention manuelle en base.

## Phase 3 — Support et sécurité des données
🟡 Support intégré (Realtime), inbox admin.
⬜ Notifications e-mail, SMTP personnalisé, sauvegarde/restauration répétées, export/suppression de compte, politique de rétention.
**Sortie :** une demande apparaît côté admin en direct ; une restauration a été répétée.

## Phase 4 — Fonctions professionnelles
⬜ Lien de partage et acceptation en ligne, facturation et acomptes, invitations d'équipe (RPC), assistant IA avec quotas persistés.
🟡 TVA par pays et multi-devises : présents dans le modèle, taux indicatifs à valider.

## Phase 5 — Échelle et robustesse
⬜ PWA et hors ligne (icônes, file IndexedDB), signature électronique, statistiques, i18n, tests de charge, CSP à nonce, revue de sécurité indépendante, runbooks.

## Prochaine étape recommandée : « Phase 1.5 — Preuve sur un vrai Supabase »
1. Créer `devispro-dev`, `db push`, rejouer les tests SQL, générer les types.
2. Parcourir à la main : inscription → entreprise → client → devis → impression ; MFA admin ; support à deux navigateurs.
3. Automatiser ces parcours en e2e (utilisateurs de test créés avec `service_role` **dans la CI uniquement**).
4. Lighthouse mobile (Slow 4G) sur `/login`, `/dashboard`, `/devis/[id]` ; budgets de `docs/06_UX_PERFORMANCE.md` dans la CI.

## Dette connue à traiter tôt
- Noms des co-équipiers (profils lisibles par leur seul propriétaire) : prévoir une vue dédiée.
- Invitations de membres (aucune écriture directe sur `memberships`) : RPC à créer.
- Table de consommation IA pour les quotas.
- Storage : buckets et policies non couverts par les migrations.
- Pagination par curseur au-delà de ~1 000 devis.
