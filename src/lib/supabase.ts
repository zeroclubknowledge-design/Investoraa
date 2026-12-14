/**
 * Supabase client. The URL and anon key are public by design: every table is
 * protected by row-level security (supabase/migrations). When they aren't set,
 * Investoraa runs in local mode and saves to this browser only.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null
export const cloudEnabled = !!supabase
