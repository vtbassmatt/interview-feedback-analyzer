"use client";

import { useEffect } from "react";

export default function ErrorPage({ error }: { error: Error }) {
  useEffect(() => { console.error("Feedback workbench failed", error); }, [error]);
  return (
    <main className="shell">
      <h1>Unable to load feedback</h1>
      <p>The survey could not be loaded or analyzed. Check the server logs and the bundled CSV format.</p>
      <button onClick={() => window.location.reload()}>Reload</button>
    </main>
  );
}
