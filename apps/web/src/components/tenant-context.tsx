'use client';

import * as React from 'react';
import type { PlanCode, TenantRole } from '@devispro/core';

export interface ClientTenant {
  userId: string;
  tenantId: string;
  tenantName: string;
  role: TenantRole;
  plan: PlanCode;
  currency: string;
  country: string;
  canWrite: boolean;
  canDelete: boolean;
}

const Ctx = React.createContext<ClientTenant | null>(null);

export function TenantProvider({ value, children }: { value: ClientTenant; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTenant(): ClientTenant {
  const v = React.useContext(Ctx);
  if (!v) throw new Error('useTenant doit être utilisé sous <TenantProvider>');
  return v;
}
