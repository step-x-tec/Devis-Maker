import type { InvoiceState } from '@devispro/core';

export const STATE_TONE: Record<InvoiceState, 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand'> = {
  planned: 'neutral',
  void: 'neutral',
  unpaid: 'info',
  partial: 'warning',
  paid: 'success',
  overdue: 'danger',
};
