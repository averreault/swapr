"use client";
/** The static build's one page: shows the view named by the URL hash. */
import { Collection } from "./Collection";
import { Compare } from "./Compare";
import { Discover } from "./Discover";
import { Likes } from "./Likes";
import { Trades } from "./Trades";
import { useHashPath } from "@/lib/static/hash-route";

const VIEWS: Record<string, () => React.JSX.Element> = {
  "/likes": Likes,
  "/collection": Collection,
  "/compare": Compare,
  "/trades": Trades,
};

export function HashRoutes() {
  const View = VIEWS[useHashPath()] ?? Discover;
  return <View />;
}
