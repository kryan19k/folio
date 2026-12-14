"use client";
export default function ErrorPage() {
  return (
    <main className="mx-auto max-w-md p-8 pt-24 text-center">
      <h1 className="text-xl font-semibold">This page could not load</h1>
      <p className="mt-2 text-sm text-muted">Check your connection, then try loading the page again.</p>
      <button className="btn-primary mt-5" onClick={() => location.reload()}>Try again</button>
    </main>
  );
}
