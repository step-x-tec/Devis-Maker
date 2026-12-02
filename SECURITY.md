# Politique de sécurité

## Signaler une vulnérabilité
Écrivez à **stepx.tec@gmail.com** avec pour objet « SÉCURITÉ — DevisPro ». Merci de **ne pas** ouvrir de ticket public.
Indiquez : ce que vous avez observé, comment le reproduire, et l'impact selon vous. N'accédez pas aux données d'autres entreprises au-delà de ce qui est nécessaire pour démontrer le problème.

Nous accusons réception sous 3 jours ouvrés, corrigeons les failles confirmées par ordre de gravité et vous informons de la correction.

## Si une clé a fuité (Supabase, Groq…)
1. **Révoquer / régénérer immédiatement** la clé chez le fournisseur (Supabase → Settings → API Keys ; Groq → console.groq.com/keys). Retirer la clé du dépôt ne suffit pas : elle reste dans l'historique Git.
2. Redéployer avec la nouvelle clé.
3. Consulter les journaux du fournisseur pour la période d'exposition.
4. Si des données personnelles ont pu être lues : informer les personnes concernées (voir `docs/03_SECURITY_BASELINE.md`).

Détails du socle de sécurité : `docs/03_SECURITY_BASELINE.md` et `docs/12_SECURITE_CLES_ET_DONNEES.md`.
