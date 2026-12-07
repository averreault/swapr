"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { words } from "@/lib/category";
import { users } from "@/lib/engine";
import { CategorySwitcher } from "./CategorySwitcher";
import { useStore } from "@/lib/store";
import { useItemRequests } from "@/lib/item-requests";
import { useReviews } from "@/lib/reviews";

const LINKS = [
  { href: "/", label: "Discover" },
  { href: "/likes", label: "Likes" },
  { href: "/collection", label: `My ${words.shelf}` },
  { href: "/compare", label: "Compare" },
  { href: "/trades", label: "Trades" },
  { href: "/review", label: "Team review" },
];

export function Nav() {
  const path = usePathname();
  const { viewerId, setViewerId, matches, incomingLikes, saveError, notice } = useStore();
  const likeCount = incomingLikes.length;
  const reviewCount = useReviews().reviews.filter((r) => r.status === "pending").length + useItemRequests().requests.filter((r) => r.status === "pending").length;
  // Trades waiting on this user: theirs, and not finished or dead.
  const activeTrades = matches.filter(
    (m) =>
      (m.trade.partyA === viewerId || m.trade.partyB === viewerId) &&
      !["completed", "cancelled", "no-deal"].includes(m.trade.state),
  ).length;
  return (
    <>
    <header className="topbar">
      <CategorySwitcher />
      <nav className="nav" aria-label="Main">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
            {l.label}
            {l.href === "/trades" && activeTrades > 0 && <span className="count">{activeTrades}</span>}
            {l.href === "/likes" && likeCount > 0 && <span className="count count-likes">{likeCount}</span>}
            {l.href === "/review" && reviewCount > 0 && <span className="count">{reviewCount}</span>}
          </Link>
        ))}
      </nav>
      <span className="spacer" />
      <label className="row viewer" style={{ gap: 8 }}>
        <span className="subtle">Viewing as</span>
        <select value={viewerId} onChange={(e) => setViewerId(e.target.value)}>
          {users.map((u) => (
            <option key={u.id} value={u.id}>{u.displayName}</option>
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
