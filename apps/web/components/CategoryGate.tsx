"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ui } from "@/lib/category";

/**
 * The category is picked in the browser (localStorage), so the server can't
 * know it. Render the app only after mount: the server's HTML is just this
 * shell, and nothing hydrates in the wrong category.
 */
export function CategoryGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.category = ui.id;
    setReady(true);
  }, []);
  if (!ready) return <div className="boot" aria-busy="true" />;
  return <>{children}</>;
}
