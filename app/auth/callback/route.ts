import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const requestedNext = request.nextUrl.searchParams.get("next") ?? "/account";
  let destination = new URL("/account", request.url);
  try {
    const candidate = new URL(requestedNext, request.url);
    if (candidate.origin === request.nextUrl.origin) destination = candidate;
  } catch {
    // Keep the safe same-origin account destination.
  }

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(destination);
    } catch {
      // Return a generic auth failure; do not expose provider or token details.
    }
  }

  const failureUrl = new URL("/login", request.url);
  failureUrl.searchParams.set("error", "verification");
  return NextResponse.redirect(failureUrl);
}
