/**
 * Standalone build of the web app for a claude.ai artifact: one page, hash
 * routes, data saved in this browser (the app's no-Supabase mode), and photo
 * checks that ask Claude from the page. Built by artifact/build.mjs.
 */
import "../app/globals.css";
import { createRoot } from "react-dom/client";
import type { ReactNode } from "react";
import { localVision } from "./vision-local";
import { usePath } from "./shims/router";

// No server here: /api/vision runs in the page; every other /api call fails,
// which is how the app knows to keep its data in this browser.
const realFetch = window.fetch.bind(window);
window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url === "/api/vision") return localVision(init);
  if (url.startsWith("/api/")) return Promise.reject(new TypeError("No server in the artifact build"));
  return realFetch(input, init);
};

async function boot() {
  // Imported after the fetch shim, so nothing calls the real /api first.
  const [{ CategoryGate }, { Nav }, { StoreProvider }, { Discover }, { Collection }, { Compare }, { Likes }, { Trades }, { TeamReview }] = await Promise.all([
    import("@/components/CategoryGate"),
    import("@/components/Nav"),
    import("@/lib/store"),
    import("@/components/Discover"),
    import("@/components/Collection"),
    import("@/components/Compare"),
    import("@/components/Likes"),
    import("@/components/Trades"),
    import("@/components/TeamReview"),
  ]);
  const ROUTES: Record<string, () => ReactNode> = {
    "/": () => <Discover />,
    "/collection": () => <Collection />,
    "/compare": () => <Compare />,
    "/likes": () => <Likes />,
    "/trades": () => <Trades />,
    "/review": () => <TeamReview />,
  };
  function App() {
    const path = usePath();
    const page = (ROUTES[path] ?? ROUTES["/"]!)();
    return (
      <CategoryGate>
        <StoreProvider>
          <div className="shell">
            <Nav />
            {page}
          </div>
        </StoreProvider>
      </CategoryGate>
    );
  }
  createRoot(document.getElementById("root")!).render(<App />);
}
void boot();
