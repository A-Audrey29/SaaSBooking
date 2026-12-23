import { requireRole } from "@/server/context/server-context";
import { ContactForm } from "@/app/contact/contact-form";

export default async function ContactPage() {
  await requireRole("super_admin", "project_admin");
  return <ContactForm />;
}
