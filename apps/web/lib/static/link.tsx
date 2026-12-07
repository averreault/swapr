"use client";
/** Stand-in for next/link in the static build: same props we use, hash navigation. */
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { go, toHash } from "./hash-route";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; children?: ReactNode };

export default function Link({ href, onClick, ...rest }: Props) {
  return (
    <a
      {...rest}
      href={toHash(href) || "#"}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        go(href);
      }}
    />
  );
}
