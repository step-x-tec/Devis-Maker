/**
 * Traduit les erreurs techniques (Supabase / Postgres / triggers du schéma) en messages
 * français compréhensibles. Les codes `plan_limit_reached`, `quote_locked`, etc. viennent
 * des fonctions SQL de `supabase/migrations/0001_core_schema.sql`.
 */
const RULES: ReadonlyArray<[RegExp, string]> = [
  [/plan_limit_reached:\s*clients/i, 'Vous avez atteint la limite de clients de votre plan. Passez à un plan supérieur pour en ajouter.'],
  [/plan_limit_reached:\s*quotes/i, 'Vous avez atteint la limite de devis de votre plan. Passez à un plan supérieur pour en créer davantage.'],
  [/plan_limit_reached:\s*members/i, "Vous avez atteint le nombre maximal de membres de votre plan."],
  [/plan_limit_reached/i, 'Limite de votre plan atteinte.'],
  [/quote_not_found/i, 'Devis introuvable.'],
  [/ai_quota_exceeded/i, 'Vos crédits de traduction du mois sont épuisés. Passez à un plan supérieur ou attendez le mois prochain.'],
  [/ai_daily_cap/i, 'Limite quotidienne atteinte. Réessayez demain.'],
  [/ai_unavailable/i, "Le service de traduction est momentanément indisponible. Réessayez dans quelques minutes (aucun crédit n'a été débité)."],
  [/ai_rate_limited/i, 'Le service de traduction est très sollicité. Réessayez dans une minute (aucun crédit débité).'],
  [/ai_bad_output/i, "La traduction n'a pas pu être produite correctement. Réessayez (aucun crédit débité)."],
  [/ai_not_configured/i, "La traduction n'est pas encore activée sur ce serveur (clé API absente)."],
  [/ai_too_many_items/i, 'Ce devis est trop long pour une traduction automatique (300 lignes maximum).'],
  [/row_cap_reached/i, 'Limite atteinte : supprimez des éléments avant d’en ajouter.'],
  [/catalog_items_dedupe/i, 'Cet article existe déjà dans la bibliothèque.'],
  [/tenant_glossary_dedupe/i, 'Ce terme existe déjà dans le glossaire.'],
  [/quote_locked/i, 'Ce devis est accepté : il ne peut plus être modifié.'],
  [/too_many_attempts/i, 'Trop de tentatives. Réessayez dans 15 minutes.'],
  [/tenant_limit_reached/i, "Vous avez atteint le nombre maximal d'entreprises."],
  [/invalid_name/i, "Le nom de l'entreprise doit contenir entre 2 et 120 caractères."],
  [/reason_required/i, 'Un motif est obligatoire.'],
  [/Invalid login credentials/i, 'E-mail ou mot de passe incorrect.'],
  [/Email not confirmed/i, "Votre e-mail n'est pas encore confirmé. Ouvrez le lien reçu par e-mail."],
  [/User already registered/i, 'Un compte existe déjà avec cet e-mail.'],
  [/Password should be at least/i, 'Mot de passe trop court.'],
  [/rate limit|too many requests|over_email_send_rate_limit/i, 'Trop de demandes. Patientez quelques minutes avant de réessayer.'],
  [/project_exists/i, 'Ce devis a un chantier en cours : supprimez le chantier pour pouvoir changer le statut du devis.'],
  [/quote_not_accepted/i, "Un chantier ou une facture ne peut venir que d'un devis accepté."],
  [/invoice_exceeds_quote/i, 'Le total des factures ne peut pas dépasser le total du marché (devis + avenants acceptés).'],
  [/amendment_below_invoiced/i, 'Le marché ne peut pas descendre sous le montant déjà facturé : annulez ou réduisez d’abord des factures.'],
  [/amendment_empty/i, 'Ajoutez au moins une ligne avant d’accepter l’avenant.'],
  [/amendment_bad_date/i, 'La date d’accord ne peut être ni future ni antérieure à la date de l’avenant.'],
  [/amendment_bad_base/i, 'La ligne indiquée n’appartient pas au devis de cet avenant.'],
  [/amendment_locked/i, 'Seul un avenant en brouillon se modifie. Un avenant refusé peut être repris en brouillon.'],
  [/amendment_frozen/i, 'Cet avenant ne peut plus être modifié ou supprimé (accepté ou annulé).'],
  [/amendment_not_found/i, 'Avenant introuvable.'],
  [/amendment_has_progress/i, 'Des travaux sont déjà enregistrés sur cet avenant : remettez d’abord l’avancement de ses lignes à 0 pour l’annuler.'],
  [/progress_not_allowed/i, 'L’avancement se saisit une fois l’avenant accepté.'],
  [/amendment_exists/i, 'Ce devis a des avenants : supprimez ou annulez-les pour pouvoir changer son statut.'],
  [/nothing_to_issue/i, "Le devis n'a aucune ligne : ajoutez-en avant d'émettre une pro forma."],
  [/proforma_frozen/i, 'Une pro forma émise ne peut plus être modifiée (annulez-la et émettez-en une nouvelle).'],
  [/proforma_void/i, 'Cette pro forma est annulée : elle ne peut plus être modifiée.'],
  [/proforma_converted/i, 'Cette pro forma a été convertie en facture.'],
  [/proforma_not_issued/i, 'Seule une pro forma émise (non convertie, non annulée) peut être convertie en facture.'],
  [/proforma_outdated/i, "Le devis a changé depuis l'émission de cette pro forma : émettez-en une nouvelle avant de convertir."],
  [/invalid_items/i, "Choisissez entre 1 et 500 lignes d'articles du devis (pas de main d'œuvre)."],
  [/invalid_expiry/i, 'La validité du lien va de 1 à 90 jours.'],
  [/invalid_markup/i, 'La marge doit être comprise entre 0 et 1000 %.'],
  [/request_frozen/i, 'Une demande déjà envoyée ou traitée ne peut plus être modifiée.'],
  [/request_not_open/i, "Cette demande n'attend plus de réponse : son lien n'est plus actif."],
  [/request_not_submitted/i, "Les prix ne s'appliquent qu'une fois, après la réponse du fournisseur."],
  [/request_not_found|rfq_not_found/i, 'Demande introuvable : le lien est incorrect ou la demande a été supprimée.'],
  [/rfq_closed/i, "Cette demande de prix n'accepte plus de réponse."],
  [/rfq_expired/i, 'Ce lien a expiré : demandez-en un nouveau à votre client.'],
  [/no_price/i, 'Indiquez au moins un prix.'],
  [/invalid_validity/i, "La validité de l'offre doit être une date à venir (dans l'année)."],
  [/invalid_prices/i, 'Un prix ou une note est invalide : corrigez puis réessayez.'],
  [/nothing_to_invoice/i, 'Il ne reste rien à facturer sur ce devis.'],
  [/balance_exists/i, 'Ce devis a déjà une facture de solde.'],
  [/invoice_frozen/i, "Une facture émise ne peut plus être modifiée (seules l'échéance et la note le peuvent)."],
  [/invoice_void/i, 'Cette facture est annulée : elle ne peut plus être modifiée.'],
  [/invoice_has_payments/i, "Cette facture a des paiements : supprimez-les avant de l'annuler."],
  [/invoice_not_issued/i, "Émettez d'abord la facture : on n'enregistre un paiement que sur une facture émise."],
  [/overpayment/i, 'Ce paiement dépasserait le montant de la facture.'],
  [/payment_in_future/i, 'La date du paiement ne peut pas être dans le futur.'],
  [/invoice_exists/i, 'Ce devis a des factures : supprimez ou annulez-les pour pouvoir changer son statut.'],
  [/invoices_quote_fk/i, 'Ce devis a des factures : il ne peut pas être supprimé.'],
  [/projects_quote_id_key/i, 'Un chantier existe déjà pour ce devis.'],
  [/row-level security|permission denied|forbidden/i, "Vous n'avez pas le droit d'effectuer cette action."],
  [/duplicate key/i, 'Cet élément existe déjà.'],
  [/violates check constraint/i, 'Une valeur saisie est invalide.'],
  [/Failed to fetch|NetworkError|network request failed/i, 'Connexion impossible. Vérifiez votre réseau et réessayez.'],
];

export function friendlyError(error: unknown, fallback = 'Une erreur est survenue. Réessayez.'): string {
  const raw =
    typeof error === 'string'
      ? error
      : error && typeof error === 'object' && 'message' in error
        ? String((error as { message: unknown }).message)
        : '';
  if (!raw) return fallback;
  for (const [re, msg] of RULES) if (re.test(raw)) return msg;
  return fallback;
}
