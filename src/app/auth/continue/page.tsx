import Link from "next/link";
import { PrimaryButton } from "@/components/ui";

export const metadata = { title: "Sign in · AquaOne Health" };

// Where the sign-in email's link lands (via GET /auth/confirm). Nothing here signs in on its own:
// an email scanner that opens the link sees this page and stops, and the code stays unused.
// Only her tap on "Sign in" POSTs the token to /auth/confirm. No script submits the form.
export default async function ContinuePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const tokenHash = typeof sp.token_hash === "string" ? sp.token_hash : "";
  const type = typeof sp.type === "string" ? sp.type : "email";

  return (
    <form method="post" action="/auth/confirm" className="flex min-h-dvh flex-col px-7 pt-16 pb-10">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <div className="flex flex-1 flex-col gap-7">
        <div className="flex size-16 items-center justify-center rounded-[18px] bg-navy">
          <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden>
            <rect x="3" y="5" width="18" height="14" rx="3" stroke="#5369EE" strokeWidth="2" fill="none" />
            <path d="M4 7l8 6 8-6" stroke="#5369EE" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="flex flex-col gap-2.5">
          <h1 className="text-[32px] leading-[37px] font-medium tracking-tight">Sign in to AquaOne Health</h1>
          <p className="text-[17px] leading-6 text-slate">Tap the button to finish signing in.</p>
        </div>
        {tokenHash ? (
          <PrimaryButton type="submit">Sign in</PrimaryButton>
        ) : (
          <p role="alert" className="rounded-2xl bg-[#FDECEE] px-4 py-3 text-[14px] leading-5 text-[#8E2335]">
            That sign-in link is missing its code. Send yourself a new one.
          </p>
        )}
      </div>
      <div className="flex flex-col items-center gap-1 text-[14px]">
        <span className="text-slate">Not working?</span>
        <Link href="/sign-in" className="font-bold text-blue">Send a new code</Link>
      </div>
    </form>
  );
}
