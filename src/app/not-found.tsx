import Link from "next/link";
export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-content-center gap-5 bg-yellow p-6">
      <h1 className="text-6xl md:text-8xl">Position<br />eliminated.</h1>
      <p className="max-w-sm">This page does not exist, or it was affected by the restructuring.</p>
      <Link href="/desk" className="btn btn-ink justify-self-start">Back to your Desk</Link>
    </main>
  );
}
