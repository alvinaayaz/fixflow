import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Your account — FIXFLOW",
};

export default async function AccountPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090b10] px-5 py-12 text-[#e8ebf2]">
      <section className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#11151e] p-8">
        <Link href="/" className="text-sm font-semibold tracking-[0.2em] text-emerald-300">FIXFLOW</Link>
        <h1 className="mt-8 text-2xl font-semibold">You&apos;re signed in</h1>
        <p className="mt-3 text-sm text-slate-400">Signed in as {user.email}</p>
        <p className="mt-6 rounded-lg border border-white/10 bg-[#090d14] p-4 text-sm leading-6 text-slate-300">
          Your existing investigations are still stored in this browser. Cloud saving is not enabled yet, and signing in has not uploaded any CSV or investigation data.
        </p>
        <form action={signOut} className="mt-8">
          <button className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200 hover:bg-white/5">Sign out</button>
        </form>
        <Link href="/" className="ml-4 text-sm text-emerald-200 hover:text-emerald-100">Return to FIXFLOW</Link>
      </section>
    </main>
  );
}
