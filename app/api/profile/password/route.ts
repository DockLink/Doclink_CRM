import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireProfile, checkRateLimit } from "@/lib/api-auth";
import { verifyCurrentPassword } from "@/lib/verify-password";

const MIN_LENGTH = 8;
const MAX_LENGTH = 72;

export async function POST(request: Request) {
  const limited = checkRateLimit(request, "profile-password", 5);
  if (limited) return limited;

  const { response } = await requireProfile(request);
  if (response) return response;

  const body = (await request.json().catch(() => null)) as { currentPassword?: string; newPassword?: string } | null;
  const currentPassword = body?.currentPassword ?? "";
  const newPassword = body?.newPassword ?? "";

  if (!currentPassword || !newPassword) {
    return NextResponse.json({ error: "Current and new password are required." }, { status: 400 });
  }
  if (newPassword.length < MIN_LENGTH || newPassword.length > MAX_LENGTH) {
    return NextResponse.json({ error: `New password must be ${MIN_LENGTH}–${MAX_LENGTH} characters.` }, { status: 400 });
  }
  if (newPassword === currentPassword) {
    return NextResponse.json({ error: "New password must be different from the current one." }, { status: 400 });
  }

  const verified = await verifyCurrentPassword(currentPassword);
  if (!verified.ok) return NextResponse.json({ error: verified.error === "Password is incorrect." ? "Current password is incorrect." : verified.error }, { status: verified.status });

  const supabase = await createClient();
  const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 400 });

  return NextResponse.json({ ok: true });
}