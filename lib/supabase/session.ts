import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseEnvironment } from "@/lib/supabase/env";

export const INVALID_SESSION_MESSAGE = "Sesi akun tidak valid atau akun telah dihapus. Silakan login kembali.";

export class InvalidSessionError extends Error {
  constructor() {
    super(INVALID_SESSION_MESSAGE);
    this.name = "InvalidSessionError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isInvalidSessionError(error: unknown, table?: string): boolean {
  if (error instanceof InvalidSessionError) return true;
  if (!isRecord(error)) return false;

  const code = typeof error.code === "string" ? error.code.toLowerCase() : "";
  const status = typeof error.status === "number" ? error.status : null;
  const description = [error.message, error.details, error.hint]
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .toLowerCase();

  if (code === "23503") {
    return description.includes("user_id")
      || (table === "profiles" && (description.includes("id") || description.includes("users")));
  }

  return status === 401
    || ["bad_jwt", "invalid_token", "jwt_expired", "token_expired", "session_not_found", "session_expired", "user_not_found", "refresh_token_not_found", "refresh_token_already_used", "pgrst301", "pgrst302"].includes(code)
    || /user (?:not found|does not exist)|user from sub claim.*does not exist|(?:invalid|expired) (?:jwt|token|session)|session (?:not found|expired|invalid)|jwt (?:expired|invalid)|refresh token.*(?:invalid|expired|not found|used)/.test(description);
}

export async function handleInvalidSession(client: SupabaseClient): Promise<void> {
  try {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) console.error("Supabase gagal menghapus sesi akun invalid.", error);
  } catch (error) {
    console.error("Supabase gagal menghapus sesi akun invalid.", error);
  }

  const environment = getSupabaseEnvironment();
  if (typeof window === "undefined" || !environment) return;

  try {
    const projectRef = new URL(environment.url).hostname.split(".")[0];
    const storageKey = `sb-${projectRef}-auth-token`;
    window.localStorage.removeItem(storageKey);
    window.localStorage.removeItem(`${storageKey}-code-verifier`);
  } catch (error) {
    console.error("Gagal membersihkan token sesi Supabase dari penyimpanan browser.", error);
  }
}
