"use client";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto grid min-h-[70dvh] max-w-3xl content-center justify-items-start gap-5 p-6">
      <h1 className="text-6xl md:text-8xl">Out of order.</h1>
      <p className="max-w-prose text-lg">This page failed to load. The problem is on our side, and nothing you filed has been lost.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={reset} className="btn btn-yellow">Try again</button>
        {/* Full page loads: whatever broke may have taken the router with it. */}
        <a href="/arcade" className="btn btn-paper">Practice a game</a>
      </div>
    </div>
  );
}
