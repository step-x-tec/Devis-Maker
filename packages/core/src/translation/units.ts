import { normalize } from './text';

/**
 * Unités traduites par le CODE, jamais par le modèle (une unité mal traduite change le sens d'un prix).
 * Conventions anglaises de bordereau de prix (BoQ britannique) : « no. », « LS » (lump sum), « lm » (mètre linéaire).
 * Une unité inconnue est conservée telle quelle.
 */
const UNIT_MAP: Record<string, string> = {
  u: 'no.',
  un: 'no.',
  unite: 'no.',
  pce: 'no.',
  pc: 'no.',
  piece: 'no.',
  pieces: 'no.',
  ens: 'LS',
  ensemble: 'LS',
  ft: 'LS',
  fft: 'LS',
  fg: 'LS',
  forfait: 'LS',
  ml: 'lm',
  m: 'm',
  metre: 'm',
  m2: 'm²',
  m3: 'm³',
  kg: 'kg',
  t: 't',
  tonne: 't',
  l: 'l',
  litre: 'l',
  h: 'hr',
  heure: 'hr',
  j: 'day',
  jr: 'day',
  jour: 'day',
  jours: 'day',
  sem: 'week',
  semaine: 'week',
  mois: 'month',
  lot: 'lot',
  sac: 'bag',
  barre: 'bar',
  br: 'bar',
  rouleau: 'roll',
  paire: 'pair',
  jeu: 'set',
  camion: 'truckload',
  voyage: 'trip',
  palette: 'pallet',
  pt: 'point',
  point: 'point',
  fut: 'drum',
  seau: 'bucket',
  boite: 'box',
  carton: 'carton',
  pers: 'person',
  personne: 'person',
};

export function translateUnit(unit: string): string {
  const raw = unit.trim();
  if (!raw) return raw;
  // « m² » / « m³ » en exposant sont normalisés vers « m2 » / « m3 » avant recherche
  const key = normalize(raw).replace(/\./g, '').replace(/²/g, '2').replace(/³/g, '3').replace(/\s+/g, '');
  return UNIT_MAP[key] ?? raw;
}
