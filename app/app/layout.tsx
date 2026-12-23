import { getServerContext } from "@/server/context/server-context";
import { isCentreInCapProject } from "@/server/queries/cap-access";
import { AppNav } from "./app-nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Menu only: the CAP pages check access themselves (requireCapCentre).
  const ctx = await getServerContext();
  const hasCap = ctx?.centreId ? await isCentreInCapProject(ctx.centreId) : false;
  return <AppNav hasCap={hasCap}>{children}</AppNav>;
}
