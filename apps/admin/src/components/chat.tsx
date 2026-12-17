'use client';

import * as React from 'react';
import { Send } from 'lucide-react';
import { Button, Textarea, cn, useToast } from '@devispro/ui';
import { friendlyError, formatRelative, supportMessageSchema, APP_NAME } from '@devispro/core';
import type { Row } from '@devispro/db';
import { supabaseBrowser } from '@/lib/supabase/client';

type Msg = Row<'support_messages'>;

/**
 * Conversation en temps réel (Supabase Realtime). Utilisée par l'app clients ET par le back-office :
 * `authorKind` dit « qui écrit » ; la base refuse de toute façon qu'un utilisateur se fasse passer pour le support.
 */
export function Chat({
  threadId,
  tenantId,
  userId,
  authorKind,
  disabled,
}: {
  threadId: string;
  tenantId: string;
  userId: string;
  authorKind: 'user' | 'staff';
  disabled?: boolean;
}) {
  const sb = React.useMemo(() => supabaseBrowser(), []);
  const toast = useToast();
  const [messages, setMessages] = React.useState<Msg[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [sending, setSending] = React.useState(false);
  const bottom = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setMessages([]);

    sb.from('support_messages')
      .select('*')
      .eq('thread_id', threadId)
      .order('created_at')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) toast.error(friendlyError(error));
        setMessages(data ?? []);
        setLoading(false);
      });

    const channel = sb
      .channel(`thread:${threadId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'support_messages', filter: `thread_id=eq.${threadId}` },
        (payload) => {
          const m = payload.new as Msg;
          setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      sb.removeChannel(channel);
    };
  }, [sb, threadId, toast]);

  React.useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const parsed = supportMessageSchema.safeParse({ body: new FormData(form).get('body') });
    if (!parsed.success) return;

    const id = crypto.randomUUID();
    const optimistic: Msg = {
      id,
      thread_id: threadId,
      tenant_id: tenantId,
      author_id: userId,
      author_kind: authorKind,
      body: parsed.data.body,
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, optimistic]);
    form.reset();
    setSending(true);
    const { error } = await sb.from('support_messages').insert({
      id,
      thread_id: threadId,
      tenant_id: tenantId,
      author_id: userId,
      author_kind: authorKind,
      body: parsed.data.body,
    });
    setSending(false);
    if (error) {
      setMessages((m) => m.filter((x) => x.id !== id));
      toast.error(friendlyError(error));
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-4" role="log" aria-live="polite" aria-busy={loading}>
        {loading ? <p className="text-center text-sm text-muted">Chargement…</p> : null}
        {messages.map((m) => {
          const mine = m.author_kind === authorKind;
          return (
            <div key={m.id} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
              <div
                className={cn(
                  'max-w-[85%] rounded-2xl px-3.5 py-2 text-sm',
                  mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md bg-slate-500/10',
                )}
              >
                {!mine ? <p className="mb-0.5 text-[11px] font-semibold opacity-70">{m.author_kind === 'staff' ? `Support ${APP_NAME}` : 'Utilisateur'}</p> : null}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                <p className={cn('mt-1 text-[10px]', mine ? 'text-white/70' : 'text-muted')}>{formatRelative(m.created_at)}</p>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
        <Textarea
          name="body"
          rows={1}
          disabled={disabled}
          placeholder={disabled ? 'Conversation clôturée' : 'Votre message…'}
          className="max-h-32 min-h-11 resize-none"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          aria-label="Votre message"
        />
        <Button type="submit" disabled={disabled} loading={sending} aria-label="Envoyer">
          <Send className="size-4" />
        </Button>
      </form>
    </div>
  );
}
