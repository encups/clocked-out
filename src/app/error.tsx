"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-5 bg-red p-6">
      <h1 className="text-6xl md:text-8xl">Out of<br />order.</h1>
      <p className="max-w-sm">Something failed on our side. Facilities has been told.</p>
      <button type="button" onClick={reset} className="btn btn-ink justify-self-start">Try again</button>
    </main>
  );
}
