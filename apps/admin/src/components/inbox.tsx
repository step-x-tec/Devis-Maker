'use client';

import * as React from 'react';
import { ArrowLeft, Inbox as InboxIcon } from 'lucide-react';
import { Badge, Card, EmptyState, Select, cn, useToast } from '@devispro/ui';
import { THREAD_STATUS_LABEL, formatRelative, friendlyError, type ThreadStatus } from '@devispro/core';
import type { Row } from '@devispro/db';
import { supabaseBrowser } from '@/lib/supabase/client';
import { Chat } from './chat';

type Thread = Row<'support_threads'>;

export function Inbox({ adminId, initial, tenantNames }: { adminId: string; initial: Thread[]; tenantNames: Record<string, string> }) {
  const sb = React.useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const [threads, setThreads] = React.useState<Thread[]>(initial);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [filter, setFilter] = React.useState<ThreadStatus | 'all'>('all');
  const active = threads.find((t) => t.id === activeId) ?? null;

  // Nouvelles demandes et changements d'état en direct (les admins MFA reçoivent tout via RLS)
  React.useEffect(() => {
    const ch = sb
      .channel('admin-inbox')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'support_threads' }, (p) => {
        const t = p.new as Thread;
        setThreads((prev) => {
          const rest = prev.filter((x) => x.id !== t.id);
          return [t, ...rest].sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
        });
      })
      .subscribe();
    return () => {
      sb.removeChannel(ch);
    };
  }, [sb]);

  async function setStatus(id: string, status: ThreadStatus) {
    setThreads((prev) => prev.map((t) => (t.id === id ? { ...t, status } : t)));
    const { error } = await sb.from('support_threads').update({ status }).eq('id', id);
    if (error) toast.error(friendlyError(error));
  }

  const visible = filter === 'all' ? threads : threads.filter((t) => t.status === filter);

  if (threads.length === 0) {
    return <EmptyState icon={<InboxIcon className="size-8" />} title="Aucune conversation" description="Les demandes des utilisateurs apparaîtront ici dès qu'elles arrivent." />;
  }

  return (
    <div className="grid h-[calc(100dvh-13rem)] min-h-[28rem] gap-4 lg:grid-cols-[20rem_1fr]">
      <div className={cn('flex min-h-0 flex-col gap-3', active && 'hidden lg:flex')}>
        <Select aria-label="Filtrer" value={filter} onChange={(e) => setFilter(e.target.value as ThreadStatus | 'all')}>
          <option value="all">Toutes</option>
          {(Object.keys(THREAD_STATUS_LABEL) as ThreadStatus[]).map((s) => (
            <option key={s} value={s}>{THREAD_STATUS_LABEL[s]}</option>
          ))}
        </Select>
        <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
          {visible.map((t) => (
            <li key={t.id}>
              <button
                onClick={() => setActiveId(t.id)}
                className={cn('w-full rounded-2xl border p-3.5 text-left transition-colors', t.id === activeId ? 'border-brand-500 bg-brand-500/5' : 'border-line bg-surface hover:bg-black/5 dark:hover:bg-white/5')}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate text-sm font-medium">{t.subject}</p>
                  <Badge tone={t.status === 'closed' ? 'neutral' : t.status === 'pending' ? 'warning' : 'success'}>{THREAD_STATUS_LABEL[t.status]}</Badge>
                </div>
                <p className="mt-1 truncate text-xs text-muted">{tenantNames[t.tenant_id] ?? 'Entreprise'} · {formatRelative(t.last_message_at)}</p>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <Card className={cn('min-h-0 overflow-hidden p-0 sm:p-0', !active && 'hidden lg:grid lg:place-items-center')}>
        {active ? (
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
              <button className="grid size-9 place-items-center rounded-lg hover:bg-black/5 lg:hidden dark:hover:bg-white/10" onClick={() => setActiveId(null)} aria-label="Retour">
                <ArrowLeft className="size-4" />
              </button>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{active.subject}</p>
                <p className="truncate text-xs text-muted">{tenantNames[active.tenant_id] ?? 'Entreprise'}</p>
              </div>
              <Select aria-label="Statut" value={active.status} onChange={(e) => setStatus(active.id, e.target.value as ThreadStatus)} className="h-9 w-auto">
                {(Object.keys(THREAD_STATUS_LABEL) as ThreadStatus[]).map((s) => (
                  <option key={s} value={s}>{THREAD_STATUS_LABEL[s]}</option>
                ))}
              </Select>
            </div>
            <div className="min-h-0 flex-1">
              <Chat threadId={active.id} tenantId={active.tenant_id} userId={adminId} authorKind="staff" />
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted">Sélectionnez une conversation.</p>
        )}
      </Card>
    </div>
  );
}
