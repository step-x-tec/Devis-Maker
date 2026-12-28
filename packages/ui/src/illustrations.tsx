import * as React from 'react';
import { Picto, type PictoName } from './pictogram';

export type IllustrationName = 'quotes' | 'site' | 'invoices' | 'people' | 'catalogue' | 'templates' | 'search' | 'support' | 'prices';

/** Scène d'un écran vide : le pictogramme de l'écran en grand, deux objets du métier autour, posés sur une ligne de sol en pointillés. */
const SCENES: Record<IllustrationName, [PictoName, PictoName, PictoName]> = {
  quotes: ['quote', 'check', 'edit'],
  site: ['site', 'ruler', 'tools'],
  invoices: ['invoice', 'money', 'calendar'],
  people: ['clients', 'chat', 'mail'],
  catalogue: ['catalogue', 'tag', 'layers'],
  templates: ['template', 'copy', 'edit'],
  search: ['search', 'quote', 'clients'],
  support: ['support', 'chat', 'mail'],
  prices: ['tag', 'send', 'quote'],
};

export function Illustration({ name, className }: { name: IllustrationName; className?: string }) {
  const [main, left, right] = SCENES[name];
  return (
    <div aria-hidden className={className}>
      <div className="relative mx-auto h-full w-[10.5rem]">
        <div className="absolute inset-x-3 bottom-1.5 h-px border-t-2 border-dashed border-line" />
        <Picto name={left} className="absolute bottom-3 left-0 size-10 -rotate-6 opacity-95" />
        <Picto name={right} className="absolute bottom-3 right-0 size-10 rotate-6 opacity-95" />
        <Picto name={main} className="absolute bottom-3 left-1/2 size-[4.5rem] -translate-x-1/2 drop-shadow-[0_6px_6px_rgb(0_26_51/0.18)]" />
      </div>
    </div>
  );
}
