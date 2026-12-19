# Édifaro (anciennement DevisPro) — Brief produit

## Vision
Le moyen le plus simple et le plus fiable, pour une entreprise du BTP d'Afrique de l'Ouest, de produire un devis professionnel, de le faire accepter par son client et de suivre ses chantiers — depuis un téléphone, même avec une connexion instable.

## Utilisateurs
- **Entrepreneur / artisan BTP** (1 à 10 personnes) : crée des devis, suit ses clients.
- **Collaborateur** (conducteur de travaux, secrétaire) : saisit, ne gère pas la facturation du compte.
- **Client final** : reçoit un lien, consulte le devis, l'accepte ou le refuse.
- **Équipe STEP-X** : administre la plateforme, vend les licences, répond au support.

## Marchés et contraintes
- Zone UEMOA / CEMAC : devise XOF/XAF, TVA variable par pays, français.
- Mobile d'abord, connexion intermittente → fonctionnement hors ligne en phase ultérieure.
- Paiement local (mobile money / cartes via un prestataire à valider) + clés de licence prépayées.

## MVP (ce qui doit exister pour vendre)
1. Inscription / connexion (e-mail + mot de passe, Google en option), création de l'entreprise.
2. Clients, catalogue d'articles, **devis** avec lignes, remise, TVA, numérotation automatique.
3. PDF professionnel (modèles personnalisables : couleurs, logo, cachet).
4. Lien de partage + acceptation en ligne par le client.
5. Plans (Gratuit / Starter / Pro / Entreprise) avec limites **appliquées côté serveur**, activation par clé de licence.
6. Application admin séparée : utilisateurs, entreprises, licences, journal d'audit, support.
7. Assistant de support intégré (messages → conversation visible côté admin).
8. Export complet des données de l'utilisateur.

## Après le MVP
Facturation et acomptes, suivi de chantier, multi-utilisateurs avec rôles, assistant IA (quotas par plan), hors ligne (PWA), signature électronique, paiement en ligne, multi-langues, statistiques.

## Indicateurs de succès
Activation (premier devis envoyé), taux d'acceptation des devis, conversion Gratuit → payant, temps de réponse du support, incidents de sécurité = 0.

## Décisions à confirmer (hypothèses non validées)
- Grille tarifaire et limites des plans (reprises du prototype).
- Prestataire de paiement et mode de renouvellement (clé prépayée vs abonnement).
- Politique de rétention des données et conformité locale (protection des données personnelles : vérifier la loi applicable dans chaque pays ciblé avec un juriste).
- Verrouillage d'un devis une fois « accepté » (déjà codé ; à valider métier).
