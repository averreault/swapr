import { Discover } from "@/components/Discover";
import { HashRoutes } from "@/components/HashRoutes";

export default function Page() {
  // The static (hosted) build has one page and routes on the URL hash.
  return process.env.NEXT_PUBLIC_STATIC_EXPORT === "1" ? <HashRoutes /> : <Discover />;
}
