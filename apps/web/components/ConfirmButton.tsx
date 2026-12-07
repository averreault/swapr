"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * A button that asks "are you sure?" in place, instead of window.confirm
 * (which embedded views such as the artifact viewer block).
 */
export function ConfirmButton({ className = "btn", label, question, confirmLabel = "Yes", onConfirm, ariaLabel }: {
  className?: string;
  label: ReactNode;
  question: string;
  confirmLabel?: string;
  onConfirm: () => void;
  ariaLabel?: string;
}) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const t = setTimeout(() => setAsking(false), 8000);
    return () => clearTimeout(t);
  }, [asking]);
  if (!asking)
    return <button type="button" className={className} aria-label={ariaLabel} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <span className="confirm-inline" role="group" aria-label={question}>
      <span className="subtle">{question}</span>{" "}
      <button type="button" className="btn btn-sm btn-danger" autoFocus onClick={() => { setAsking(false); onConfirm(); }}>{confirmLabel}</button>{" "}
      <button type="button" className="btn btn-sm" onClick={() => setAsking(false)}>No</button>
    </span>
  );
}
