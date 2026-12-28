import * as React from 'react';

/**
 * Pictogrammes BTP en couleur (48 × 48) : des objets du métier — casque, devis, facture, billets, brique… — dessinés en aplats à deux
 * tons (une face claire, une face sombre, un reflet), sans contour ni dégradé : nets à toute taille, légers, identiques en thème
 * clair et sombre. Palette de l'identité : bleu de marque, marine, cyan ; vert = encaissé/validé ; doré = argent ; rouge = danger.
 */
export type PictoName =
  | 'dashboard' | 'quote' | 'site' | 'invoice' | 'report' | 'template' | 'client' | 'clients' | 'catalogue' | 'support' | 'plan'
  | 'settings' | 'more' | 'money' | 'coins' | 'alert' | 'print' | 'send' | 'calendar' | 'check' | 'edit' | 'trash' | 'copy'
  | 'download' | 'upload' | 'ruler' | 'camera' | 'notebook' | 'tools' | 'hourglass' | 'search' | 'globe' | 'tag' | 'lock' | 'link'
  | 'mail' | 'chat' | 'flag' | 'calculator' | 'layers' | 'diff' | 'building' | 'clock';

import { ART_A } from './picto-art-a';
import { ART_B } from './picto-art-b';

export const PICTO_ART = { ...ART_A, ...ART_B } as Record<PictoName, React.ReactNode>;
