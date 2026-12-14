"use client";
import { startTransition, useActionState } from "react";
import { signIn } from "@/app/actions";
import { Logo } from "@/components/ui";
import demo from "@/lib/demo-accounts.json";

export function LoginForm() {
  const [error, action, pending] = useActionState(signIn, null);
  const demoSignIn = (email: string) => {
    const form = new FormData();
    form.set("email", email);
    form.set("password", demo.password);
    startTransition(() => action(form));
  };
  return (
    <div className="w-full max-w-sm rounded-2xl border border-line bg-raised p-6 shadow-sm sm:p-8">
      <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight"><Logo />Folio</h1>
      <p className="mt-1 text-sm text-muted">Demo workspace. Accounts are public, so keep private text out.</p>
      <div className="mt-6 space-y-2">
        {demo.accounts.map((a) => (
          <button key={a.email} type="button" disabled={pending} onClick={() => demoSignIn(a.email)}
            className="block w-full rounded-lg border border-line px-4 py-2.5 text-left hover:border-accent hover:bg-accent-soft disabled:opacity-60">
            <span className="block text-sm font-medium">Continue as {a.name}</span>
            <span className="block text-sm text-muted">{a.role}</span>
          </button>
        ))}
      </div>
      <form action={action} className="mt-6 space-y-3 border-t border-line pt-6">
        <label className="block text-sm font-medium">Email
          <input name="email" type="email" autoComplete="username" required className="field mt-1 font-normal" />
        </label>
        <label className="block text-sm font-medium">Password
          <input name="password" type="password" autoComplete="current-password" required className="field mt-1 font-normal" />
        </label>
        <button className="btn-primary w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
        <p role="alert" className="text-sm text-bad empty:hidden">{error}</p>
        <p className="text-sm text-muted">Demo password: <code>{demo.password}</code></p>
      </form>
    </div>
  );
}
