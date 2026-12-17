'use client';

import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, LifeBuoy, MessageSquarePlus, Plus, Send, X } from 'lucide-react';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Textarea, cn, useToast } from '@devispro/ui';
import { THREAD_STATUS_LABEL, formatRelative, friendlyError, supportThreadSchema, APP_NAME } from '@devispro/core';
import type { Row } from '@devispro/db';
import { supabaseBrowser } from '@/lib/supabase/client';
import { useTenant } from '../tenant-context';
import { Chat } from './chat';
import { THREAD_STATUS_ICON } from '@/lib/icons';

type Thread = Row<'support_threads'>;

export function SupportView({ initialThreads }: { initialThreads: Thread[] }) {
  const { tenantId, userId } = useTenant();
  const toast = useToast();
  const qc = useQueryClient();
  const sb = React.useMemo(() => supabaseBrowser(), []);

  const { data: threads = [] } = useQuery({
    queryKey: ['threads', tenantId],
    queryFn: async () => {
      const { data, error } = await sb
        .from('support_threads')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('last_message_at', { ascending: false });
      if (error) throw new Error(error.message);
      return data;
    },
    initialData: initialThreads,
  });

  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);
  const active = threads.find((t) => t.id === activeId) ?? null;

  async function createThread(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const parsed = supportThreadSchema.safeParse({ subject: f.get('subject'), body: f.get('body') });
    if (!parsed.success) {
      const fe: Record<string, string> = {};
      for (const i of parsed.error.issues) fe[String(i.path[0])] ??= i.message;
      setErrors(fe);
      return;
    }
    setErrors({});
    setBusy(true);
    const id = crypto.randomUUID();
    const { error: e1 } = await sb
      .from('support_threads')
      .insert({ id, tenant_id: tenantId, created_by: userId, subject: parsed.data.subject });
    if (e1) {
      setBusy(false);
      toast.error(friendlyError(e1));
      return;
    }
    const { error: e2 } = await sb.from('support_messages').insert({
      thread_id: id,
      tenant_id: tenantId,
      author_id: userId,
      author_kind: 'user',
      body: parsed.data.body,
    });
    setBusy(false);
    if (e2) toast.error(friendlyError(e2));
    setCreating(false);
    await qc.invalidateQueries({ queryKey: ['threads', tenantId] });
    setActiveId(id);
    toast.success('Message envoyé. Nous vous répondons ici.');
  }

  return (
    <>
      <PageHeader
        icon={LifeBuoy}
        title="Support"
        description="Une question, une idée, un problème ? Écrivez-nous : la réponse apparaît ici."
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus className="size-4" aria-hidden /> Nouvelle demande
          </Button>
        }
      />

      {threads.length === 0 ? (
        <EmptyState
          icon={<LifeBuoy className="size-8" />}
          title="Aucune conversation"
          description={`Posez votre première question à l'équipe ${APP_NAME}.`}
          action={<Button icon={MessageSquarePlus} onClick={() => setCreating(true)}>Écrire au support</Button>}
        />
      ) : (
        <div className="grid h-[calc(100dvh-14rem)] min-h-[26rem] gap-4 lg:grid-cols-[18rem_1fr]">
          <ul className={cn('space-y-2 overflow-y-auto', active && 'hidden lg:block')}>
            {threads.map((t) => (
              <li key={t.id}>
                <button
                  onClick={() => setActiveId(t.id)}
                  className={cn(
                    'w-full rounded-2xl border p-3.5 text-left transition-colors',
                    t.id === activeId ? 'border-brand-500 bg-brand-500/5' : 'border-line bg-surface hover:bg-black/5 dark:hover:bg-white/5',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-medium">{t.subject}</p>
                    <Badge tone={t.status === 'closed' ? 'neutral' : t.status === 'pending' ? 'warning' : 'success'} icon={THREAD_STATUS_ICON[t.status]}>
                      {THREAD_STATUS_LABEL[t.status]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted">{formatRelative(t.last_message_at)}</p>
                </button>
              </li>
            ))}
          </ul>

          <Card className={cn('min-h-0 overflow-hidden p-0 sm:p-0', !active && 'hidden lg:grid lg:place-items-center')}>
            {active ? (
              <div className="flex h-full min-h-0 flex-col">
                <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
                  <button className="grid size-9 place-items-center rounded-lg hover:bg-black/5 lg:hidden dark:hover:bg-white/10" onClick={() => setActiveId(null)} aria-label="Retour à la liste">
                    <ArrowLeft className="size-4" />
                  </button>
                  <p className="truncate text-sm font-semibold">{active.subject}</p>
                </div>
                <div className="min-h-0 flex-1">
                  <Chat threadId={active.id} tenantId={tenantId} userId={userId} authorKind="user" disabled={active.status === 'closed'} />
                </div>
              </div>
            ) : (
              <p className="text-sm text-muted">Sélectionnez une conversation.</p>
            )}
          </Card>
        </div>
      )}

      <Dialog open={creating} onClose={() => setCreating(false)} icon={MessageSquarePlus} title="Nouvelle demande">
        <form onSubmit={createThread} noValidate className="space-y-3">
          <Field label="Sujet" htmlFor="s-subject" error={errors.subject}>
            <Input id="s-subject" name="subject" placeholder="Ex. Question sur ma facturation" autoFocus />
          </Field>
          <Field label="Votre message" htmlFor="s-body" error={errors.body}>
            <Textarea id="s-body" name="body" rows={5} />
          </Field>
          <div className="flex justify-end gap-2 pt-1">
            <Button icon={X} variant="secondary" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button icon={Send} type="submit" loading={busy}>
              Envoyer
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
