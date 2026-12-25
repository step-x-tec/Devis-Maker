/** Adresse du logo servi par l'application (même route que la pastille de l'entreprise) ; `v` change quand le logo change. */
export const companyLogoUrl = (tenantId: string, version: string | null): string => `/api/company-logo?t=${tenantId}${version ? `&v=${encodeURIComponent(version)}` : ''}`;
