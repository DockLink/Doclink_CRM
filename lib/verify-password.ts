import { createClient as createStatelessClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/** Verify the signed-in user's password without mutating session cookies. */
export async function verifyCurrentPassword(password: string): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  if (!password?.trim()) {
    return { ok: false, error: "Password is required.", status: 400 };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) return { ok: false, error: "Unauthorized", status: 401 };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return { ok: false, error: "Server is not configured.", status: 500 };

  const verifier = createStatelessClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await verifier.auth.signInWithPassword({ email: user.email, password });
  if (error) return { ok: false, error: "Password is incorrect.", status: 400 };
  return { ok: true };
}
