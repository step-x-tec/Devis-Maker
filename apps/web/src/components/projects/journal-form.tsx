'use client';

import * as React from 'react';
import { Check, X } from 'lucide-react';
import { Button, Field, Input, Select, Textarea } from '@devispro/ui';
import { WEATHERS, WEATHER_LABEL, siteLogSchema, toIsoDate, type SiteLogInput } from '@devispro/core';
import type { SiteLogRow } from '@/lib/site-journal-queries';

interface Draft {
  log_on: string;
  weather: string;
  workers: string;
  summary: string;
  issues: string;
}

const fresh = (): Draft => ({ log_on: toIsoDate(), weather: '', workers: '', summary: '', issues: '' });
const fromRow = (l: SiteLogRow): Draft => ({ log_on: l.log_on, weather: l.weather ?? '', workers: l.workers === null ? '' : String(l.workers), summary: l.summary, issues: l.issues ?? '' });

/** Une entrée du journal : ce qui s'est fait aujourd'hui, avec la météo et l'effectif si on les connaît. Seul le texte est obligatoire. */
export function JournalForm({ initial, submitLabel, onSubmit, onCancel }: { initial?: SiteLogRow; submitLabel: string; onSubmit: (v: SiteLogInput) => void; onCancel: () => void }) {
  const [d, setD] = React.useState<Draft>(() => (initial ? fromRow(initial) : fresh()));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const patch = (p: Partial<Draft>) => setD((prev) => ({ ...prev, ...p }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = siteLogSchema.safeParse({ ...d, workers: d.workers.replace(/\s/g, '') });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      return setErrors(next);
    }
    setErrors({});
    onSubmit(parsed.data);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <Field label="Travaux du jour" htmlFor="jl-summary" error={errors.summary}>
        <Textarea id="jl-summary" rows={4} maxLength={2000} autoFocus value={d.summary} onChange={(e) => patch({ summary: e.target.value })} placeholder="Ex. Coulage de la dalle du salon, ferraillage des poteaux de l'étage" />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Date" htmlFor="jl-date" error={errors.log_on}>
          <Input id="jl-date" type="date" value={d.log_on} onChange={(e) => patch({ log_on: e.target.value })} />
        </Field>
        <Field label="Météo" htmlFor="jl-weather" error={errors.weather}>
          <Select id="jl-weather" value={d.weather} onChange={(e) => patch({ weather: e.target.value })}>
            <option value="">Non précisée</option>
            {WEATHERS.map((w) => (
              <option key={w} value={w}>
                {WEATHER_LABEL[w]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Effectif" htmlFor="jl-workers" error={errors.workers}>
          <Input id="jl-workers" inputMode="numeric" value={d.workers} onChange={(e) => patch({ workers: e.target.value })} placeholder="Ouvriers" />
        </Field>
      </div>
      <Field label="Difficultés, retards (facultatif)" htmlFor="jl-issues" error={errors.issues}>
        <Textarea id="jl-issues" rows={2} maxLength={1000} value={d.issues} onChange={(e) => patch({ issues: e.target.value })} placeholder="Ex. Pluie à 15 h, arrêt d'une heure ; livraison de fer en retard" />
      </Field>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" icon={X} onClick={onCancel}>
          Annuler
        </Button>
        <Button type="submit" icon={Check}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
