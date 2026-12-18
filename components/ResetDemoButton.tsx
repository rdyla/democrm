"use client";

import { useFormStatus } from "react-dom";

export function ResetDemoButton({ action }: { action: () => Promise<void> }) {
  return (
    <form action={action}>
      <Submit />
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className="btn-secondary shrink-0">
      {pending ? "Resetting…" : "Reset demo data"}
    </button>
  );
}
