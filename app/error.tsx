'use client';
import { useEffect } from 'react';

// Rendered outside the translation context, so it shows both languages.
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto max-w-xl rounded-xl border border-line bg-white p-8 text-center">
      <p className="font-heading text-lg font-semibold">Kuna hitilafu · Something went wrong</p>
      {error.digest ? <p className="mt-2 text-xs text-slate">Ref: {error.digest}</p> : null}
      <button onClick={reset} className="mt-4 min-h-12 rounded-lg bg-brand px-6 font-bold text-white">
        Jaribu tena · Try again
      </button>
    </div>
  );
}
