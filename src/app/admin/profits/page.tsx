import { requireAdmin } from "@/lib/auth";
import { ProfitsClient } from "@/components/admin/profits-client";

export const dynamic = "force-dynamic";

export default async function AdminProfitsPage() {
  await requireAdmin();
  return <ProfitsClient />;
}
