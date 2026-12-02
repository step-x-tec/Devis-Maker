# DevisPro — Configuration Google Auth
© 2025 STEP-X Technologies

## Étape 1 — Google Cloud Console

1. Allez sur https://console.cloud.google.com
2. Créez un projet ou sélectionnez le vôtre
3. Menu → **APIs & Services → Credentials**
4. **+ Create Credentials → OAuth 2.0 Client ID**
5. Application type: **Web application**
6. Nom: `DevisPro`
7. **Authorized JavaScript origins** — ajoutez:
   ```
   https://VOTRE-PROJET.supabase.co
   https://devispro.netlify.app
   ```
8. **Authorized redirect URIs** — ajoutez:
   ```
   https://VOTRE-PROJET.supabase.co/auth/v1/callback
   ```
9. Cliquez **Create**
10. Copiez le **Client ID** et le **Client Secret**

---

## Étape 2 — Supabase Dashboard

1. Allez sur https://supabase.com/dashboard/project/VOTRE-PROJET
2. **Authentication → Providers**
3. Trouvez **Google** → cliquez pour l'activer
4. Collez votre **Client ID** et **Client Secret** de Google
5. Copiez l'URL de callback affiché par Supabase:
   ```
   https://VOTRE-PROJET.supabase.co/auth/v1/callback
   ```
6. Cliquez **Save**

---

## Étape 3 — Mettre à jour l'URL de redirection dans l'app

Dans `DevisPro_Ultimate_v11.html`, cherchez:
```js
const redirectTo = window.location.href.startsWith('file://')
  ? 'https://devispro.netlify.app'   // ← Votre domaine ici
```

Remplacez `https://devispro.netlify.app` par votre vraie URL Netlify.

---

## Étape 4 — Supabase URL Configuration

Dans Supabase → **Authentication → URL Configuration**:
- **Site URL**: `https://devispro.netlify.app`
- **Redirect URLs**: ajouter `https://devispro.netlify.app`

---

## Comment ça fonctionne

```
Utilisateur clique "Continuer avec Google"
        ↓
authGoogle() → _sb.auth.signInWithOAuth({ provider: 'google' })
        ↓
Redirect vers Google (page de sélection de compte)
        ↓
Google redirige vers Supabase callback
        ↓
Supabase crée l'utilisateur si nouveau + JWT
        ↓
Redirect vers DevisPro (redirectTo URL)
        ↓
onAuthStateChange(SIGNED_IN) → loadProfile() → pullAll() → showApp()
```

Si c'est un **nouvel utilisateur Google**, le trigger `handle_new_user()`
crée automatiquement son tenant + profil + settings + 14 jours Pro gratuits.

---

## Test en local (file://)

La connexion Google **ne fonctionne pas** depuis `file://` car Google
exige une URL HTTPS pour les redirections. Déployez sur Netlify d'abord.


---
## Interrupteur `GOOGLE_ENABLED` (v11 corrigée)
Les boutons « Continuer avec Google » sont **masqués par défaut**. Après avoir activé le fournisseur Google
dans Supabase (Authentication → Providers) et ajouté l'URL de redirection, ouvrez `DevisPro_Ultimate_v11.html`,
cherchez `const GOOGLE_ENABLED = false;` et passez-le à `true`.
