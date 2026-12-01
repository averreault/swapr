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
  const { viewerId, setViewerId, matches, mode, swiped, inventoryVersion, saveError, notice } = useStore();
  const likeCount = useMemo(() => {
    const matched = new Set(matches.map((m) => m.proposal.key));
    return incomingLikesFor(viewerId, { mode }).filter((p) => !swiped.has(p.key) && !matched.has(p.key)).length;
  }, [viewerId, mode, swiped, matches, inventoryVersion]);
  // Trades waiting on this user: theirs, and not finished or dead.
  const activeTrades = matches.filter(
    (m) =>
      (m.trade.partyA === viewerId || m.trade.partyB === viewerId) &&
      !["completed", "cancelled", "no-deal"].includes(m.trade.state),
  ).length;
  return (
    <>
    <header className="topbar">
      <Link href="/" className="brand" aria-label="scent swapr, home"><span className="brand-scent">scent</span> swapr</Link>
      <nav className="nav" aria-label="Main">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
            {l.label}
            {l.href === "/trades" && activeTrades > 0 && <span className="count">{activeTrades}</span>}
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
    {notice && (
      <div className="toast" role="status">
        {notice} {notice.includes("Trades") && <Link href="/trades" style={{ textDecoration: "underline" }}>Open Trades →</Link>}
      </div>
    )}
    </>
  );
}
