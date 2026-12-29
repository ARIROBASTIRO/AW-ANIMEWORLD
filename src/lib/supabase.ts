import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// The app runs in one of two modes:
//  - Supabase mode: VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY are set.
//    Auth, catalog, user data and admin writes go to the real backend.
//  - Demo mode: keys missing (or VITE_DEMO_MODE=true). A seeded fictional
//    catalog lives in localStorage with full local CRUD, clearly labeled.
// The anon key is public by design; RLS policies protect the data.
// The service_role key must NEVER be used in this frontend.

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const forceDemo = String(import.meta.env.VITE_DEMO_MODE || '').toLowerCase() === 'true';

export const isSupabaseConfigured = Boolean(url && anon && !forceDemo);
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anon!)
  : null;
