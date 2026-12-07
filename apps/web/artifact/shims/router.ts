/**
 * Hash routing for the standalone artifact build: the artifact viewer only
 * passes a plain #name through its URL, so "/trades" lives at "#trades".
 */
import { useSyncExternalStore } from "react";

export const toHash = (href: string) => "#" + href.replace(/^\/+/, "").split(/[?#]/)[0];
export const currentPath = () => "/" + (typeof window === "undefined" ? "" : window.location.hash.replace(/^#/, ""));

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export function navigate(href: string) {
  const h = toHash(href);
  if (h === "#") {
    // Clear the hash without leaving a bare "#" in the address.
    if (window.location.hash) {
      history.pushState(null, "", window.location.pathname + window.location.search);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    }
  } else window.location.hash = h;
  window.scrollTo(0, 0);
}

export const usePath = () => useSyncExternalStore(subscribe, currentPath, () => "/");
