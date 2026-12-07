"use client";
/** Stand-in for next/navigation in the static build. */
import { go, useHashPath } from "./hash-route";

export const usePathname = useHashPath;
export function useRouter() {
  return { push: go, replace: go, back: () => history.back(), forward: () => history.forward(), refresh: () => {}, prefetch: () => {} };
}
