import Link from "next/link";
import { LoginForm } from "./login-form";

export const metadata = {
  title: "Sign in — FIXFLOW",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  const configurationMissing = params.error === "configuration";

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#090b10] px-5 py-12 text-[#e8ebf2]">
      <section className="w-full max-w-md rounded-2xl border border-white/10 bg-[#11151e] p-8 shadow-2xl">
        <Link href="/" className="text-sm font-semibold tracking-[0.2em] text-emerald-300">FIXFLOW</Link>
        <h1 className="mt-8 text-2xl font-semibold">Your data workspace</h1>
        <p className="mt-2 text-sm leading-6 text-slate-400">
          Sign in to access your account. CSV analysis and existing investigations remain in this browser unless you explicitly save a copy to the cloud.
        </p>
        {configurationMissing && (
          <p role="alert" className="mt-5 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200">
            Account access is not configured yet. No data has been uploaded.
          </p>
        )}
        {params.error === "verification" && (
          <p role="alert" className="mt-5 rounded-lg border border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-200">
            That verification link could not be completed. Request a fresh link and try again.
          </p>
        )}
        <LoginForm />
        <Link href="/" className="mt-8 inline-block text-sm text-slate-400 hover:text-white">← Back to local analysis</Link>
      </section>
    </main>
  );
}
