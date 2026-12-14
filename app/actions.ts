"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(_state: string | null, form: FormData): Promise<string | null> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return "Enter an email and password.";
  const { error } = await (await createClient()).auth.signInWithPassword({ email, password });
  if (error) return error.status === 400 ? "That email and password do not match." : "Sign-in is unavailable right now. Please try again.";
  redirect("/documents");
}

export async function signOut() {
  await (await createClient()).auth.signOut({ scope: "local" }); // demo accounts are shared
  redirect("/login");
}
