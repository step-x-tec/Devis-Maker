'use client';

import * as React from 'react';
import { FileUp, X } from 'lucide-react';
import { Button, Dialog, Textarea, useToast } from '@devispro/ui';
import { MAX_IMPORT_CHARS, formatMoney, formatQuantity, importQuoteTable, type ImportedLine } from '@devispro/core';

const PREVIEW_ROWS = 8;
const SHOWN_ISSUES = 6;

/**
 * Import des lignes d'un tableau Excel : on colle les cellules (Ctrl+C dans Excel, Ctrl+V ici) ou on charge un fichier CSV.
 * L'aperçu montre ce qui sera ajouté et pourquoi une ligne est ignorée ; rien n'est écrit avant « Importer ».
 */
export function ImportDialog({ currency, onImport, onClose }: { currency: string; onImport: (lines: ImportedLine[]) => void; onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = React.useState('');
  const fileRef = React.useRef<HTMLInputElement>(null);
  const result = React.useMemo(() => (text.trim() === '' ? null : importQuoteTable(text)), [text]);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) return toast.error('Fichier Excel non lu directement : dans Excel, copiez les cellules et collez-les ici, ou enregistrez en « CSV ».');
    if (file.size > MAX_IMPORT_CHARS) return toast.error('Fichier trop volumineux. Importez-le en plusieurs fois.');
    try {
      setText(await file.text());
    } catch {
      toast.error('Ce fichier ne peut pas être lu.');
    }
  }

  const ok = result && !result.error && result.lines.length > 0;
  return (
    <Dialog open onClose={onClose} icon={FileUp} title="Importer des lignes depuis Excel">
      <p className="mb-3 text-xs text-muted">
        Dans Excel, sélectionnez vos lignes (avec la ligne de titres <strong className="text-ink">Désignation · Unité · Quantité · Prix unitaire</strong>), copiez, puis collez ci-dessous. Les lignes s’ajoutent à la suite, sans lot.
      </p>
      <Textarea aria-label="Cellules copiées depuis Excel" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Désignation\tUnité\tQuantité\tPrix unitaire\nBéton dosé à 350\tm3\t12,5\t95000'} className="mb-2 font-mono text-xs" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" className="sr-only" tabIndex={-1} onChange={onFile} />
        <Button variant="secondary" size="sm" icon={FileUp} onClick={() => fileRef.current?.click()}>
          Charger un fichier CSV
        </Button>
        {text ? (
          <Button variant="ghost" size="sm" icon={X} onClick={() => setText('')}>
            Vider
          </Button>
        ) : null}
      </div>

      {result?.error ? (
        <p role="alert" className="mb-3 text-sm text-red-600 dark:text-red-400">
          {result.error}
        </p>
      ) : null}

      {result && !result.error ? (
        <div className="mb-3 space-y-2" aria-live="polite">
          <p className="text-sm">
            <strong>{result.lines.length}</strong> ligne{result.lines.length > 1 ? 's' : ''} à importer
            {result.skippedTitles > 0 ? <span className="text-muted"> · {result.skippedTitles} titre{result.skippedTitles > 1 ? 's' : ''} sans quantité ni prix ignoré{result.skippedTitles > 1 ? 's' : ''}</span> : null}
          </p>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-xs">
              <thead className="bg-black/5 text-left text-muted dark:bg-white/5">
                <tr>
                  <th className="px-2 py-1.5 font-medium">Désignation</th>
                  <th className="px-2 py-1.5 font-medium">Unité</th>
                  <th className="px-2 py-1.5 text-right font-medium">Qté</th>
                  <th className="px-2 py-1.5 text-right font-medium">Prix unitaire</th>
                </tr>
              </thead>
              <tbody>
                {result.lines.slice(0, PREVIEW_ROWS).map((l) => (
                  <tr key={l.row} className="border-t border-line">
                    <td className="max-w-[16rem] truncate px-2 py-1.5">{l.label}</td>
                    <td className="px-2 py-1.5">{l.unit}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatQuantity(l.qty)}</td>
                    <td className="px-2 py-1.5 text-right tabular-nums">{formatMoney(l.unit_price, currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.lines.length > PREVIEW_ROWS ? <p className="text-xs text-muted">… et {result.lines.length - PREVIEW_ROWS} autre{result.lines.length - PREVIEW_ROWS > 1 ? 's' : ''}.</p> : null}
        </div>
      ) : null}

      {result && result.issues.length > 0 ? (
        <ul className="mb-3 space-y-0.5 text-xs text-amber-700 dark:text-amber-300">
          {result.issues.slice(0, SHOWN_ISSUES).map((i, k) => (
            <li key={k}>
              Ligne {i.row} : {i.message}
            </li>
          ))}
          {result.issues.length > SHOWN_ISSUES ? <li>… et {result.issues.length - SHOWN_ISSUES} autre{result.issues.length - SHOWN_ISSUES > 1 ? 's' : ''} remarque{result.issues.length - SHOWN_ISSUES > 1 ? 's' : ''}.</li> : null}
        </ul>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" icon={X} onClick={onClose}>
          Annuler
        </Button>
        <Button
          icon={FileUp}
          disabled={!ok}
          onClick={() => {
            if (!ok) return;
            onImport(result.lines);
            toast.success(`${result.lines.length} ligne${result.lines.length > 1 ? 's' : ''} importée${result.lines.length > 1 ? 's' : ''}.`);
            onClose();
          }}
        >
          {ok ? `Importer ${result.lines.length} ligne${result.lines.length > 1 ? 's' : ''}` : 'Importer'}
        </Button>
      </div>
    </Dialog>
  );
}
