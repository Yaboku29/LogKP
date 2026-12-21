import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnvironment } from "@/lib/supabase/env";

let browserClient: SupabaseClient | null = null;

export function createBrowserSupabaseClient(): SupabaseClient | null {
  const environment = getSupabaseEnvironment();
  if (!environment) return null;
  if (!browserClient) {
    browserClient = createBrowserClient(environment.url, environment.anonKey);
  }
  return browserClient;
}
