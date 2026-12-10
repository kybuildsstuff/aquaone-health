import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServer } from "@/lib/supabase/server";
import { linkMember } from "@/lib/members.server";

// The link in the sign-in email lands here (token_hash flow, see docs/supabase-dashboard-settings.md).
//
// GET never signs in. School and work email scanners (Microsoft Defender Safe Links, Mimecast,
// Proofpoint) open every link in an email before the member sees it. The link and the 6-digit code
// are one single-use token, so a GET that verified it used up her code too ("That code didn't
// work", a member on a university address, 9 Dec 2026). GET now only sends her to /auth/continue,
// a page with a "Sign in" button; the button POSTs here, and only the POST verifies.
export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") ?? "email";
  const to = request.nextUrl.clone();
  to.search = "";
  if (!tokenHash) {
    to.pathname = "/sign-in";
    to.searchParams.set("error", "link_expired");
    return NextResponse.redirect(to);
  }
  to.pathname = "/auth/continue";
  to.searchParams.set("token_hash", tokenHash);
  to.searchParams.set("type", type);
  return NextResponse.redirect(to);
}

// The "Sign in" button on /auth/continue. 303 so the browser follows with a GET.
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null);
  const tokenHash = form?.get("token_hash");
  const type = (form?.get("type") ?? "email") as EmailOtpType;
  const to = request.nextUrl.clone();
  to.search = "";

  if (typeof tokenHash === "string" && tokenHash) {
    const supabase = await supabaseServer();
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error && data.user?.email) {
      await linkMember(data.user.id, data.user.email);
      to.pathname = "/start";
      return NextResponse.redirect(to, 303);
    }
  }
  to.pathname = "/sign-in";
  to.searchParams.set("error", "link_expired");
  return NextResponse.redirect(to, 303);
}
