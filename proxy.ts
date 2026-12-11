import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { UserRole } from "@/lib/types";
import {
  SESSION_STARTED_COOKIE,
  sessionAgeExceeded,
} from "@/lib/session-policy";

const publicPaths = [
  "/login",
  "/forgot-password",
  "/reset-password",
  "/api/auth/login",
];

function roleFromValue(value: unknown): UserRole | null {
  return value === "superadmin" || value === "admin" ? value : null;
}

async function getRole(
  supabase: ReturnType<typeof createServerClient>,
  user: { id: string; app_metadata?: Record<string, unknown> },
): Promise<UserRole | null> {
  // Prefer the CRM profile table (same source of truth as API routes).
  const { data: profile, error } = await supabase
    .from("users")
    .select("role,is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!error && profile) {
    if (!profile.is_active) return null;
    return roleFromValue(profile.role);
  }

  // Fallback when PostgREST/RLS cannot read public.users (e.g. missing GRANT).
  // JWT app_metadata.role is maintained by seed + user/profile APIs.
  return roleFromValue(user.app_metadata?.role);
}

async function getReportsAccessStatus(
  supabase: ReturnType<typeof createServerClient>,
  user: { id: string; app_metadata?: Record<string, unknown> },
): Promise<401 | 403 | null> {
  const { data: profile, error } = await supabase
    .from("users")
    .select("role,is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (!error && profile) {
    if (!profile.is_active) return 401;
    return roleFromValue(profile.role) ? null : 403;
  }

  const metadataRole = user.app_metadata?.role;
  if (roleFromValue(metadataRole)) return null;
  return typeof metadataRole === "string" ? 403 : 401;
}

function clearSessionCookies(response: NextResponse) {
  response.cookies.set(SESSION_STARTED_COOKIE, "", { path: "/", maxAge: 0 });
  response.cookies.set(`${SESSION_STARTED_COOKIE}_client`, "", { path: "/", maxAge: 0 });
}

function reportsAccessDenied(response: NextResponse, status: 401 | 403) {
  const denied = NextResponse.json(
    { error: status === 401 ? "Unauthorized" : "Forbidden" },
    { status },
  );
  response.cookies.getAll().forEach((cookie) => denied.cookies.set(cookie));
  return denied;
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const { data: { user } } = await supabase.auth.getUser();
  const isPublicPath = publicPaths.some((path) => request.nextUrl.pathname.startsWith(path));
  const isReportsPage =
    request.nextUrl.pathname === "/reports" || request.nextUrl.pathname.startsWith("/reports/");

  if (user) {
    const startedRaw = request.cookies.get(SESSION_STARTED_COOKIE)?.value;
    const startedAt = startedRaw ? Number(startedRaw) : NaN;

    if (!Number.isFinite(startedAt)) {
      // Existing sessions created before this cookie existed: stamp "now"
      // so they get a full 8-hour window from first request after deploy.
      const now = String(Date.now());
      response.cookies.set(SESSION_STARTED_COOKIE, now, {
        path: "/",
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        httpOnly: true,
        maxAge: 8 * 60 * 60,
      });
      response.cookies.set(`${SESSION_STARTED_COOKIE}_client`, now, {
        path: "/",
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        httpOnly: false,
        maxAge: 8 * 60 * 60,
      });
    } else if (sessionAgeExceeded(startedAt)) {
      await supabase.auth.signOut();
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.search = "reason=expired";
      const redirect = NextResponse.redirect(loginUrl);
      clearSessionCookies(redirect);
      return redirect;
    }
  }

  if (isReportsPage) {
    if (!user) return reportsAccessDenied(response, 401);
    const accessStatus = await getReportsAccessStatus(supabase, user);
    if (accessStatus) return reportsAccessDenied(response, accessStatus);
  }

  if (!user && !isPublicPath) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  const role = user ? await getRole(supabase, user) : null;

  if (user && !role && !isPublicPath) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("error", "role_not_configured");
    return NextResponse.redirect(loginUrl);
  }

  if (user && request.nextUrl.pathname.startsWith("/settings") && role !== "superadmin") {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  if (user && request.nextUrl.pathname.startsWith("/invoices") && role !== "superadmin") {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  if (user && request.nextUrl.pathname.startsWith("/finance") && role !== "superadmin") {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";
    return NextResponse.redirect(dashboardUrl);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
