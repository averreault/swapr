/**
 * Hash routing for the static (hosted) build, where there is no server to
 * serve /likes, /trades... as pages. A route "/likes" lives at "#likes";
 * "/" is no hash. Only used when STATIC_EXPORT=1 (see next.config.mjs).
 */
import { useSyncExternalStore } from "react";

export const toHash = (href: string) => (href === "/" ? "" : "#" + href.replace(/^\//, ""));

const read = () => {
  if (typeof window === "undefined") return "/";
  const h = window.location.hash.replace(/^#/, "");
  return h ? "/" + h : "/";
};

const subscribe = (cb: () => void) => {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
};

export function go(href: string) {
  const hash = toHash(href);
  if (hash) window.location.hash = hash;
  else if (window.location.hash) {
    history.replaceState(null, "", window.location.pathname + window.location.search);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }
  window.scrollTo(0, 0);
}

export const useHashPath = () => useSyncExternalStore(subscribe, read, () => "/");
