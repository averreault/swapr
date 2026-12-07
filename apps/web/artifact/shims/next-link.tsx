import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react";
import { navigate, toHash } from "./router";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string; children?: ReactNode };

/** next/link stand-in: same props, hash routes. */
export default function Link({ href, onClick, children, ...rest }: Props) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    navigate(href);
  };
  return <a href={toHash(href) === "#" ? "#" : toHash(href)} onClick={go} {...rest}>{children}</a>;
}
