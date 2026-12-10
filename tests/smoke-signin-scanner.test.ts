// Sign-in survives an email link scanner, through the real entry points of a running app
// (local `next start`/`next dev` or the production URL).
//   APP_URL=http://localhost:3000 npx vitest run tests/smoke-signin-scanner.test.ts
// Why: school and work mail systems open every link in an email before the member does. When
// GET /auth/confirm verified the token, the scanner used up the link AND the 6-digit code (they
// are one single-use token), so a member on a university address could never sign in (9 Dec 2026).
// Without APP_URL it reports NOT RUN (never a pass). The disposable member is deleted and the
// residue is asserted zero.
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";

config({ path: ".env.local", quiet: true });
const APP = process.env.APP_URL?.replace(/\/$/, "");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const anon = () => createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });

if (!APP) console.log("smoke-signin-scanner: NOT RUN (set APP_URL to run it)");

const email = `smoke-${randomUUID().slice(0, 8)}@test.invalid`;
let userId = "";

const newLink = async () => {
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw link.error;
  return link.data.properties;
};
const emailedLink = (hash: string) => `${APP}/auth/confirm?token_hash=${hash}&type=magiclink`;
// A scanner: GET the link, follow every redirect, read the page, never tap anything.
const scan = (hash: string) => fetch(emailedLink(hash), { redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; SafeLinks scanner)" } });
const tapSignIn = (hash: string) =>
  fetch(`${APP}/auth/confirm`, { method: "POST", body: new URLSearchParams({ token_hash: hash, type: "magiclink" }), redirect: "manual" });

describe.skipIf(!APP)(`sign-in vs an email link scanner (${APP})`, () => {
  beforeAll(async () => {
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true });
    if (error) throw error;
    userId = data.user.id;
    const m = await admin.from("members").insert({ email, shopify_customer_id: "TEST", status: "trial", trial_ends_at: new Date(Date.now() + 30 * 86400000).toISOString() });
    if (m.error) throw m.error;
  });

  afterAll(async () => {
    await admin.from("members").delete().eq("email", email).eq("shopify_customer_id", "TEST");
    if (userId) await admin.auth.admin.deleteUser(userId);
    const users = (await admin.auth.admin.listUsers({ perPage: 1000 })).data.users.filter((u) => u.email === email).length;
    const members = (await admin.from("members").select("id", { count: "exact", head: true }).eq("email", email)).count;
    expect([users, members]).toEqual([0, 0]);
  });

  it("opening the emailed link signs nobody in: it shows a Sign in button and sets no session", async () => {
    const p = await newLink();
    const res = await fetch(emailedLink(p.hashed_token), { redirect: "manual" });
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/auth/continue");
    expect(res.headers.getSetCookie().join(";")).not.toMatch(/sb-.*-auth-token/);
    const page = await scan(p.hashed_token);
    const html = await page.text();
    expect(page.status).toBe(200);
    expect(html).toMatch(/action="\/auth\/confirm"/);
    expect(html).toContain(p.hashed_token);
  });

  it("after a scanner opens the link, the 6-digit code from the same email still signs her in", async () => {
    const p = await newLink();
    await scan(p.hashed_token);
    await scan(p.hashed_token); // some scanners open a link more than once
    const { data, error } = await anon().auth.verifyOtp({ email, token: p.email_otp, type: "email" });
    expect(error).toBeNull();
    expect(data.user?.email).toBe(email);
  });

  it("after a scanner opens the link, tapping Sign in on the page still signs her in", async () => {
    const p = await newLink();
    await scan(p.hashed_token);
    const res = await tapSignIn(p.hashed_token);
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toMatch(/\/start$/);
    expect(res.headers.getSetCookie().join(";")).toMatch(/sb-.*-auth-token/);
  });

  it("a used or broken token sends her back to sign-in with the expired-link message", async () => {
    const p = await newLink();
    expect((await tapSignIn(p.hashed_token)).status).toBe(303);
    for (const res of [await tapSignIn(p.hashed_token), await tapSignIn("not-a-token"), await fetch(`${APP}/auth/confirm`, { method: "POST", redirect: "manual" })]) {
      expect(res.status).toBe(303);
      const to = new URL(res.headers.get("location")!);
      expect([to.pathname, to.searchParams.get("error")]).toEqual(["/sign-in", "link_expired"]);
    }
  });
});
