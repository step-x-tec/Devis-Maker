'use client';

import * as React from 'react';
import { Check, X } from 'lucide-react';
import { Button, Field, Input, Textarea } from '@devispro/ui';
import { siteSnagSchema, toIsoDate, type SiteSnagInput } from '@devispro/core';
import type { SiteSnagRow } from '@/lib/site-journal-queries';

interface Draft {
  title: string;
  location: string;
  detail: string;
  raised_on: string;
}

/** Une réserve : ce qui est à reprendre et où. Seul le titre est obligatoire ; elle naît « à reprendre ». */
export function SnagForm({ initial, submitLabel, onSubmit, onCancel }: { initial?: SiteSnagRow; submitLabel: string; onSubmit: (v: SiteSnagInput) => void; onCancel: () => void }) {
  const [d, setD] = React.useState<Draft>(() => ({ title: initial?.title ?? '', location: initial?.location ?? '', detail: initial?.detail ?? '', raised_on: initial?.raised_on ?? toIsoDate() }));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const patch = (p: Partial<Draft>) => setD((prev) => ({ ...prev, ...p }));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = siteSnagSchema.safeParse(d);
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
      <Field label="Ce qui est à reprendre" htmlFor="sn-title" error={errors.title}>
        <Input id="sn-title" autoFocus maxLength={200} value={d.title} onChange={(e) => patch({ title: e.target.value })} placeholder="Ex. Fissure au plafond" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Où (facultatif)" htmlFor="sn-loc" error={errors.location}>
          <Input id="sn-loc" maxLength={120} value={d.location} onChange={(e) => patch({ location: e.target.value })} placeholder="Chambre 2" />
        </Field>
        <Field label="Constatée le" htmlFor="sn-date" error={errors.raised_on}>
          <Input id="sn-date" type="date" value={d.raised_on} disabled={Boolean(initial)} onChange={(e) => patch({ raised_on: e.target.value })} />
        </Field>
      </div>
      <Field label="Précisions (facultatif)" htmlFor="sn-detail" error={errors.detail}>
        <Textarea id="sn-detail" rows={3} maxLength={1000} value={d.detail} onChange={(e) => patch({ detail: e.target.value })} />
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
