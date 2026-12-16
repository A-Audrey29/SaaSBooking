import { requireRole } from "@/server/context/server-context";
import { listAllProviders } from "@/server/queries/provider";
import { listAllMetiers } from "@/server/queries/metier";
import { listDirectoryRequestsForCentre } from "@/server/queries/directory-booking";
import { ProvidersDirectoryClient } from "./providers-directory-client";
import { MyDirectoryRequests } from "./my-directory-requests";

export default async function AppProvidersPage() {
  const ctx = await requireRole("referent");

  const [providers, metiers, requests] = await Promise.all([
    listAllProviders(),
    listAllMetiers(),
    ctx.centreId ? listDirectoryRequestsForCentre(ctx.centreId) : Promise.resolve([]),
  ]);

  return (
    <>
      <ProvidersDirectoryClient providers={providers} metiers={metiers} />
      <MyDirectoryRequests requests={requests} />
    </>
  );
}
