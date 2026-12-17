import { createClient } from '@supabase/supabase-js';

// Publishable key: safe to ship in the browser. Row Level Security limits data to household members.
export const SUPABASE_URL = 'https://kabpjkwkcofqxanrofnc.supabase.co';
const SUPABASE_KEY = 'sb_publishable_nDvvBna6t-n2B4AH_5CveA_GKic7ruK';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

export const BUCKET = 'recipe-photos';
