"use client";

import { useActionState } from "react";
import { signIn, signUp, type AuthActionState } from "@/app/auth/actions";

const initialState: AuthActionState = {};

export function LoginForm() {
  const [signInState, signInAction, signingIn] = useActionState(signIn, initialState);
  const [signUpState, signUpAction, signingUp] = useActionState(signUp, initialState);

  return (
    <div className="mt-8 space-y-8">
      <form action={signInAction} className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-200">Sign in</h2>
        <label className="block text-sm text-slate-300">
          Email
          <input name="email" type="email" autoComplete="email" required className="mt-2 w-full rounded-lg border border-white/10 bg-[#090d14] px-3 py-3 text-white outline-none focus:border-emerald-300" />
        </label>
        <label className="block text-sm text-slate-300">
          Password
          <input name="password" type="password" autoComplete="current-password" required className="mt-2 w-full rounded-lg border border-white/10 bg-[#090d14] px-3 py-3 text-white outline-none focus:border-emerald-300" />
        </label>
        {signInState.error && <p role="alert" className="text-sm text-rose-300">{signInState.error}</p>}
        <button disabled={signingIn} className="w-full rounded-lg bg-emerald-300 px-4 py-3 font-semibold text-[#07110b] disabled:opacity-50">
          {signingIn ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div className="border-t border-white/10" />

      <form action={signUpAction} className="space-y-4">
        <h2 className="text-sm font-semibold text-slate-200">Create an account</h2>
        <label className="block text-sm text-slate-300">
          Email
          <input name="email" type="email" autoComplete="email" required className="mt-2 w-full rounded-lg border border-white/10 bg-[#090d14] px-3 py-3 text-white outline-none focus:border-emerald-300" />
        </label>
        <label className="block text-sm text-slate-300">
          Password
          <input name="password" type="password" autoComplete="new-password" minLength={10} required className="mt-2 w-full rounded-lg border border-white/10 bg-[#090d14] px-3 py-3 text-white outline-none focus:border-emerald-300" />
        </label>
        {signUpState.error && <p role="alert" className="text-sm text-rose-300">{signUpState.error}</p>}
        {signUpState.message && <p role="status" className="text-sm text-emerald-200">{signUpState.message}</p>}
        <button disabled={signingUp} className="w-full rounded-lg border border-emerald-300/40 px-4 py-3 font-semibold text-emerald-200 disabled:opacity-50">
          {signingUp ? "Creating account…" : "Create account"}
        </button>
      </form>
    </div>
  );
}
