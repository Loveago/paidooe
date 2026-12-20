import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { StorefrontSubnav } from "@/components/storefront/storefront-subnav";

/**
 * Auth gate for every /dashboard/storefront page.
 * Open to all authenticated users.
 */
export default async function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="space-y-6">
      <StorefrontSubnav />
      {children}
    </div>
  );
}
