import { createClient } from '@supabase/supabase-js';

// Server-only: never import this module into a Client Component.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export function getAdminSupabase() {
  if (!url || !serviceKey) throw new Error('Configurazione Supabase server mancante.');
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
}
