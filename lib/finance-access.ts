import { NextResponse } from "next/server";
import { requireProfile, requireRole } from "@/lib/api-auth";

export async function requireFinanceAccess(request: Request) {
  const { profile, response } = await requireProfile(request);
  if (response || !profile) {
    return { profile: null as null, response: response ?? NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const forbidden = requireRole(profile, "superadmin");
  if (forbidden) return { profile: null as null, response: forbidden };
  return { profile, response: null as null };
}
