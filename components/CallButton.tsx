"use client";

export function CallButton({
  phoneNumber,
  patientId,
  name,
  email,
  compact = false,
}: {
  phoneNumber: string;
  patientId: string;
  name?: string;
  email?: string;
  compact?: boolean;
}) {
  function dial() {
    window.dispatchEvent(
      new CustomEvent("ehr:dial", { detail: { phoneNumber, patientId, name, email } }),
    );
  }
  return (
    <button
      type="button"
      onClick={dial}
      className={compact ? "btn-secondary px-2.5 py-1 text-xs" : "btn-primary"}
      title="Place call via Zoom Contact Center"
    >
      <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5" aria-hidden>
        <path d="M4 3h3l1.5 4-2 1.2a9 9 0 0 0 5.3 5.3l1.2-2L17 13v3a1 1 0 0 1-1 1A13 13 0 0 1 3 4a1 1 0 0 1 1-1Z" />
      </svg>
      <span>Call</span>
    </button>
  );
}
