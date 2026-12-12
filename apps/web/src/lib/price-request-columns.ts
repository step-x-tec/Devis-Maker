/*
 * Fichier SANS 'use client' : la page serveur (`devis/[id]/prix/page.tsx`) lit cette constante.
 * Importée depuis un module « client », elle deviendrait une référence opaque et non la chaîne de texte
 * (erreur « .split is not a function » en production).
 */
/** `token_hash` n'est lisible par personne : on liste TOUJOURS les colonnes (un `select('*')` serait refusé). */
export const PRICE_REQUEST_COLUMNS =
  'id,tenant_id,quote_id,supplier_name,title,note,markup_pct,auto_apply,status,expires_at,submitted_at,responder_name,responder_comment,offer_valid_until,applied_at,created_by,created_at,updated_at';
