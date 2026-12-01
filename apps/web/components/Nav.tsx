"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { incomingLikesFor, tasteSummary, users } from "@/lib/engine";
import { useStore } from "@/lib/store";

const LINKS = [
  { href: "/", label: "Discover" },
  { href: "/likes", label: "Likes" },
  { href: "/collection", label: "My shelf" },
  { href: "/compare", label: "Compare" },
  { href: "/trades", label: "Trades" },
];

export function Nav() {
  const path = usePathname();
  const { viewerId, setViewerId, matches, mode, swiped, inventoryVersion, saveError } = useStore();
  const likeCount = useMemo(
    () => incomingLikesFor(viewerId, { mode }).filter((p) => !swiped.has(p.key)).length,
    [viewerId, mode, swiped, inventoryVersion],
  );
  return (
    <>
    <header className="topbar">
      <Link href="/" className="brand">Q<span>Zips</span></Link>
      <nav className="nav" aria-label="Main">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
            {l.label}
            {l.href === "/trades" && matches.length > 0 && <span className="count">{matches.length}</span>}
            {l.href === "/likes" && likeCount > 0 && <span className="count">{likeCount}</span>}
          </Link>
        ))}
      </nav>
      <span className="spacer" />
      <label className="row viewer" style={{ gap: 8 }}>
        <span className="subtle">Viewing as</span>
        <select value={viewerId} onChange={(e) => setViewerId(e.target.value)}>
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.displayName} — {tasteSummary(u.id)}</option>
          ))}
        </select>
      </label>
    </header>
    {saveError && <div className="banner bad" role="alert" style={{ marginBottom: 16 }}>Couldn't save your last change: {saveError}</div>}
    </>
  );
}
