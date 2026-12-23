import { redirect } from "next/navigation";
import { getRedirectForRole, getServerContext } from "@/server/context/server-context";

/**
 * Old shared address: the contact form now lives inside each space (so the left menu stays).
 * Kept so bookmarks and old emails still work.
 */
export default async function ContactRedirectPage() {
  const ctx = await getServerContext();
  if (!ctx) redirect("/login");
  redirect(`${getRedirectForRole(ctx.role)}/contact`);
}
