import { requireAdmin } from "@/lib/auth";
import { RefundRequestsClient } from "@/components/admin/refund-requests-client";

export const dynamic = "force-dynamic";

export default async function AdminRefundRequestsPage() {
  await requireAdmin();
  return <RefundRequestsClient />;
}
