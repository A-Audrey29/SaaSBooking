import { requireRole } from "@/server/context/server-context";
import { getProviderByUserId } from "@/server/queries/provider";
import { getMyPendingAndCancelledSlots } from "@/server/queries/provider-missions";
import { listDirectoryRequestsForProvider } from "@/server/queries/directory-booking";
import { MissionsClient } from "./missions-client";
import { DirectoryRequestsSection } from "./directory-requests-section";

export default async function MissionsPage() {
  const ctx = await requireRole("provider");
  const provider = await getProviderByUserId(ctx.userId);

  const [slots, directoryRequests] = provider
    ? await Promise.all([
        getMyPendingAndCancelledSlots(provider.id),
        listDirectoryRequestsForProvider(provider.id),
      ])
    : [[], []];

  return (
    <div className="px-4 md:px-8 py-6 md:py-8 max-w-[1100px] mx-auto">
      <h1 className="text-h-2xl font-semibold tracking-tight">Missions</h1>
      <MissionsClient slots={slots} />
      <DirectoryRequestsSection requests={directoryRequests} />
    </div>
  );
}
