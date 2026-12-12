"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthActionState = { error?: string; message?: string };

const SIGN_IN_ERROR = "Email or password is incorrect. Check your details and try again.";
const SIGN_UP_ERROR = "We couldn't create the account with those details. Check them and try again.";

function getVerificationRedirectUrl(): string | null {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (!configured) return null;

  try {
    const site = new URL(configured);
    const isLocalHttp = site.protocol === "http:" && ["localhost", "127.0.0.1"].includes(site.hostname);
    if (site.protocol !== "https:" && !isLocalHttp) return null;
    if (site.username || site.password) return null;
    return new URL("/auth/callback", site).toString();
  } catch {
    return null;
  }
}

export async function signIn(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Enter your email and password." };

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: SIGN_IN_ERROR };
  } catch {
    return { error: "Account sign-in is temporarily unavailable. Please try again later." };
  }

  redirect("/account");
}

export async function signUp(_state: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return { error: "Enter your email and a password." };
  if (password.length < 10) return { error: "Use a password with at least 10 characters." };

  const emailRedirectTo = getVerificationRedirectUrl();
  if (!emailRedirectTo) {
    return { error: "Account verification is not configured correctly yet. Please try again later." };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo },
    });
    // Keep the response identical for existing and new addresses to avoid account enumeration.
    if (error) return { error: SIGN_UP_ERROR };
  } catch {
    return { error: "Account creation is temporarily unavailable. Please try again later." };
  }

  return { message: "If account creation succeeds, a verification link will arrive by email. Your investigations remain local until you explicitly save one to the cloud." };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
