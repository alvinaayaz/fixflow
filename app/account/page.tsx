import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { listCloudInvestigations, removeCloudInvestigationFromAccount } from "@/app/cloud/actions";
import { ImportCloudCopyButton } from "@/app/cloud/import-cloud-copy-button";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Your account — FIXFLOW",
};

export default async function AccountPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const cloud = await listCloudInvestigations();

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090b10] px-5 py-12 text-[#e8ebf2]">
      <section className="w-full max-w-xl rounded-2xl border border-white/10 bg-[#11151e] p-8">
        <Link href="/" className="text-sm font-semibold tracking-[0.2em] text-emerald-300">FIXFLOW</Link>
        <h1 className="mt-8 text-2xl font-semibold">You&apos;re signed in</h1>
        <p className="mt-3 text-sm text-slate-400">Signed in as {user.email}</p>
        <p className="mt-6 rounded-lg border border-white/10 bg-[#090d14] p-4 text-sm leading-6 text-slate-300">
          Your browser investigations remain local unless you explicitly save a separate cloud copy. Signing in alone never uploads a CSV or investigation.
        </p>
        <section className="mt-8 border-t border-white/10 pt-6">
          <h2 className="text-sm font-semibold text-white">Cloud investigations</h2>
          <p className="mt-1 text-xs leading-5 text-slate-400">
            Only separate copies you explicitly saved are listed here. Importing creates a new browser-local investigation. Removing a cloud copy does not delete its browser-local original.
          </p>
          {!cloud.ok && <p className="mt-4 text-sm text-amber-200">Cloud storage is not configured or could not be reached.</p>}
          {cloud.ok && cloud.items.length === 0 && <p className="mt-4 text-sm text-slate-500">No cloud copies saved yet.</p>}
          {cloud.ok && cloud.items.length > 0 && (
            <ul className="mt-4 space-y-3">
              {cloud.items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#090d14] p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-slate-200">{item.name}</p>
                    <p className="mt-1 truncate text-xs text-slate-500">{item.source_filename} · revision {item.version}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <ImportCloudCopyButton id={item.id} />
                    <form action={removeCloudInvestigationFromAccount}>
                      <input type="hidden" name="id" value={item.id} />
                      <button className="rounded-md border border-rose-300/20 px-2 py-1.5 text-xs text-rose-200 hover:bg-rose-300/10">Remove cloud copy</button>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <form action={signOut} className="mt-8">
          <button className="rounded-lg border border-white/15 px-4 py-2 text-sm text-slate-200 hover:bg-white/5">Sign out</button>
        </form>
        <Link href="/" className="ml-4 text-sm text-emerald-200 hover:text-emerald-100">Return to FIXFLOW</Link>
      </section>
    </main>
  );
}
