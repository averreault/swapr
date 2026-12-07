import { navigate, usePath } from "./router";

/** next/navigation stand-ins for the hash-routed artifact build. */
export const usePathname = usePath;
export const useRouter = () => ({ push: navigate, replace: navigate, back: () => history.back(), refresh: () => {} });
