# Traduction IA des devis (français → anglais) et API Groq

## Pourquoi l'ancien code Groq ne marchait plus
Le prototype appelait `llama-3.3-70b-versatile`. Groq a annoncé l'arrêt de ce modèle (page *Deprecations* : 16/08/2026) et recommande `openai/gpt-oss-120b`. Un modèle retiré renvoie une erreur 4xx : tout l'assistant tombait en panne d'un coup.

| Avant | Maintenant |
|---|---|
| `llama-3.3-70b-versatile` en dur dans le navigateur | `openai/gpt-oss-120b`, repli `openai/gpt-oss-20b`, liste modifiable par `GROQ_MODELS` sans redéployer le code |
| `max_tokens` | `max_completion_tokens` (compte le raisonnement **et** la réponse) |
| Clé Groq dans le navigateur (prototype) | Clé **serveur** (`GROQ_API_KEY`), jamais exposée |
| Erreur brute de l'API affichée | Erreurs classées : clé refusée, limite atteinte, modèle retiré (→ repli automatique), indisponible, sortie illisible |

> Avant de changer `GROQ_MODELS`, vérifier https://console.groq.com/docs/models et https://console.groq.com/docs/deprecations : les noms évoluent.

Le prototype (`reference/DevisPro_Ultimate_v11.html`) a reçu le même correctif minimal (modèle + repli + paramètres + libellés) et ses copies ont été resynchronisées. Il reste une référence : la vraie traduction vit dans l'application.

## Architecture
```
Navigateur ──POST /api/translate {quoteId, lang:'en'}──▶ Route serveur Next.js
                                                          │ identité de l'utilisateur (RLS), pas de service_role
                                                          ├─ ai_consume()  réserve 1 crédit (quota du plan + plafond 200/jour)
                                                          ├─ lit devis + lignes + glossaire entreprise + mémoire (catalogue)
                                                          ├─ translateQuote() : pipeline pur, testé (packages/core)
                                                          │     └─ groqJson() : Groq, JSON Schema strict, repli de modèle
                                                          ├─ écrit quote_translations (reviewed = false)
                                                          └─ en cas d'échec : ai_refund()  → crédit rendu
```
Pourquoi une route serveur et non une Edge Function : même identité/RLS que le reste de l'app, une seule base de code testée, pas de `service_role`. Une Edge Function reste possible plus tard (la logique est dans `packages/core`, indépendante).

## Ce qui fait la qualité (au-delà du mot à mot)
1. **Glossaire BTP intégré (≈ 376 termes)** : « chaînage » → *ring beam*, « semelle filante » → *strip footing*, « ferraillage » → *reinforcement*, etc. Seuls les termes **présents dans le devis** sont injectés dans la consigne (économie de jetons, moins de bruit). Pluriels gérés.
2. **Glossaire de l'entreprise** (Articles → Glossaire de traduction) : **prioritaire** sur le glossaire intégré.
3. **Mémoire de traduction** : si un article de la bibliothèque a une désignation anglaise, elle est reprise **telle quelle** (cohérence entre devis, zéro appel pour ces lignes).
4. **Unités traduites par le code, pas par l'IA** : u→no., ens/forfait→LS, ml→lm, j→day, h→hr, m²/m³ conservés… (convention des *Bills of Quantities* britanniques).
5. **Anglais britannique** (BoQ), sortie en **JSON Schema strict** avec index entiers : l'IA ne peut ni sauter, ni dupliquer, ni réordonner une ligne.
6. **Validation déterministe après coup** : mêmes nombres/dimensions qu'à la source (empreinte des chiffres), pas de mot français résiduel, longueur plausible, pas de ligne vide. Une ligne douteuse est retraduite **une fois** avec une consigne ciblée ; si elle reste douteuse elle est **signalée « à vérifier »** — jamais acceptée silencieusement.
7. **Découpage** : 40 lignes par appel, 3 appels en parallèle, 300 lignes max par devis.
8. **Relecture humaine obligatoire avant envoi** : la traduction est enregistrée « non relue » ; l'impression affiche un bandeau d'alerte tant qu'elle ne l'est pas, ou si le devis a changé depuis (empreinte SHA-256 du titre, des conditions et des désignations — quantités et prix exclus).

## Ce qui ne change jamais
- **Les montants** : la traduction ne contient ni prix, ni quantité. L'impression anglaise lit les montants dans la base ; la mise en forme suit les usages anglais (`1,234.50`, `15%`, dates britanniques).
- **Les devis acceptés/verrouillés** peuvent être traduits : les traductions sont stockées à part (`quote_translations`), la table des lignes n'est pas touchée.

## Crédits
`plans.ai_credits_month` : Gratuit 0 · Starter 5 · Pro 50 · Entreprise illimité. **Ces valeurs sont des hypothèses commerciales à confirmer.** Réservation atomique avant l'appel (verrou consultatif), remboursement si l'appel échoue, plafond de sécurité de 200/jour même en illimité, chaque crédit tracé dans l'audit. La table `ai_usage_events` est illisible côté client.

## Confidentialité (à afficher dans les CGU / politique de confidentialité)
Sont envoyés à Groq : **titre, conditions et désignations** des lignes (et unités). **Jamais** : nom, e-mail, téléphone, adresse du client, prix, montants. Le panneau de traduction rappelle ce point avant l'envoi. Vérifier les conditions de traitement des données de Groq pour votre cas d'usage avant le lancement.

## Mise en route
1. Créer une clé sur https://console.groq.com/keys.
2. Hébergeur (Vercel/Netlify), application **web uniquement** : `GROQ_API_KEY=gsk_…` (pas de préfixe `NEXT_PUBLIC_`). Optionnel : `GROQ_MODELS=openai/gpt-oss-120b,openai/gpt-oss-20b`.
3. `supabase db push` (migration `0003_catalog_translation_ai.sql`).
4. Tester avec un devis de 3 lignes sur un plan Starter, puis relire la traduction.

## Limites connues (honnêteté)
- **Non testé contre l'API Groq réelle** (pas de clé ni d'accès réseau dans l'environnement de construction) : le client est testé avec un faux `fetch` (repli, erreurs, 429, sorties invalides) et le pipeline avec un faux LLM. **Premier essai réel indispensable** ; ajuster `reasoning_effort` (`medium` aujourd'hui) / `max_completion_tokens` (8192) si besoin.
- Le comportement exact du JSON Schema strict dépend du modèle servi ; en cas de refus, le client retente puis classe l'erreur `ai_bad_output` (crédit remboursé).
- La concurrence de `ai_consume` (verrou consultatif) n'est pas testée en parallèle, seulement en séquence.
- Anglais uniquement. D'autres langues = un glossaire par langue + `DOC_LABELS` + un `lang` autorisé dans la base.
- La qualité d'une traduction automatique n'est pas garantie : d'où la relecture et le drapeau « à vérifier ».
