import Link from "next/link";
export default function NotFound() {
  return (
    <main className="mx-auto max-w-md p-8 pt-24 text-center">
      <h1 className="text-xl font-semibold">Document not found</h1>
      <p className="mt-2 text-sm text-muted">It may not exist, or this account may not have access. Ask the owner to share it with you.</p>
      <Link href="/documents" className="btn-primary mt-5">Back to documents</Link>
    </main>
  );
}
