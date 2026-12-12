"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthActionState = { error?: string; message?: string };

export async function signIn(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Enter your email and password." };

  let authError: string | undefined;
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) authError = error.message;
  } catch {
    return { error: "Account sign-in is not configured yet. Try again after the service is configured." };
  }

  if (authError) return { error: authError };
  redirect("/account");
}

export async function signUp(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Enter your email and a password." };
  if (password.length < 10) return { error: "Use a password with at least 10 characters." };

  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin") ?? process.env.NEXT_PUBLIC_SITE_URL;
  if (!origin) return { error: "The site URL is not configured for account verification." };

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: new URL("/auth/callback", origin).toString() },
    });
    if (error) return { error: error.message };
  } catch {
    return { error: "Account creation is not configured yet. Try again after the service is configured." };
  }

  return { message: "Check your email for the verification link. Your investigations remain local until you explicitly save one to the cloud." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
