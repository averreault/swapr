"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { tagline } from "@/lib/category";
import { users } from "@/lib/engine";
import { useStore } from "@/lib/store";

const LINKS = [
  { href: "/", label: "Discover" },
  { href: "/collection", label: "My shelf" },
  { href: "/compare", label: "Compare" },
  { href: "/trades", label: "Trades" },
];

export function Nav() {
  const path = usePathname();
  const { viewerId, setViewerId, matches } = useStore();
  return (
    <header className="topbar">
      <Link href="/" className="brand">Q<span>Zips</span></Link>
      <nav className="nav" aria-label="Main">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
            {l.label}
            {l.href === "/trades" && matches.length > 0 && <span className="count">{matches.length}</span>}
          </Link>
        ))}
      </nav>
      <span className="spacer" />
      <label className="row" style={{ gap: 8 }}>
        <span className="subtle">Viewing as</span>
        <select value={viewerId} onChange={(e) => setViewerId(e.target.value)}>
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.displayName} — {tagline(u.id)}</option>
          ))}
        </select>
      </label>
    </header>
  );
}
