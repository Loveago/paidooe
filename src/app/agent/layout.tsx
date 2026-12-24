import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { AgentShell } from "@/components/agent/agent-shell";
import { BroadcastPopup } from "@/components/broadcast/broadcast-popup";
import { SessionGuard } from "@/components/auth/session-guard";

export const metadata: Metadata = {
  title: "Partner Hub | Sub-Agent Portal",
  description: "Sub-Agent Partner Portal — manage data orders, storefronts, and affiliate commissions.",
};

export default async function AgentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  return (
    <AgentShell user={user}>
      {user && <SessionGuard agentMode />}
      {children}
      <BroadcastPopup placement="SUB_AGENT_DASHBOARD" />
    </AgentShell>
  );
}
