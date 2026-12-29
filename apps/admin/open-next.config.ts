import { defineCloudflareConfig } from '@opennextjs/cloudflare';

// Aucun cache incrémental externe (R2/KV) : l'application n'utilise ni ISR ni revalidation de pages, tout est rendu à la demande.
export default defineCloudflareConfig({});
