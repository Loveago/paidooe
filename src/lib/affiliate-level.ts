import { prisma } from "@/lib/prisma";

export const AGENT_DOMAIN = "agent.topiphy.com";
export const SUB_AGENT_STOREFRONT_DOMAIN = "buydata.topiphy.com";
export const MAIN_STOREFRONT_DOMAIN = "topiphy.com";
export const MAIN_PLATFORM_DOMAIN = "topit9.com";

export const MAX_AFFILIATE_LEVEL_HOPS = 10;

export interface AffiliateLevelInfo {
  level: 0 | 1 | 2 | 3 | number;
  label: "Main Agent" | "Sub-Agent L1" | "Sub-Agent L2" | "Sub-Agent L3" | string;
  isSubAgent: boolean;
}

export function formatAffiliateLevel(level: number): AffiliateLevelInfo {
  if (level <= 0) {
    return { level: 0, label: "Main Agent", isSubAgent: false };
  }
  if (level === 1) {
    return { level: 1, label: "Sub-Agent L1", isSubAgent: true };
  }
  if (level === 2) {
    return { level: 2, label: "Sub-Agent L2", isSubAgent: true };
  }
  if (level === 3) {
    return { level: 3, label: "Sub-Agent L3", isSubAgent: true };
  }
  return { level, label: `Sub-Agent L${level}`, isSubAgent: true };
}

/**
 * Computes affiliate level info for a list of users in-memory.
 * Walks up referredById up to MAX_AFFILIATE_LEVEL_HOPS with cycle protection.
 */
export function computeAffiliateLevelMap(
  users: Array<{ id: string; referredById: string | null }>
): Map<string, AffiliateLevelInfo> {
  const parentMap = new Map<string, string | null>();
  for (const user of users) {
    parentMap.set(user.id, user.referredById);
  }

  const levelMap = new Map<string, AffiliateLevelInfo>();

  for (const user of users) {
    let depth = 0;
    let currentParentId = user.referredById;
    const visited = new Set<string>([user.id]);

    while (currentParentId && depth < MAX_AFFILIATE_LEVEL_HOPS) {
      if (visited.has(currentParentId)) {
        break;
      }
      visited.add(currentParentId);
      depth += 1;
      currentParentId = parentMap.get(currentParentId) ?? null;
    }

    levelMap.set(user.id, formatAffiliateLevel(depth));
  }

  return levelMap;
}

/**
 * Queries the database to compute a single user's affiliate level.
 * Walks up referredById up to MAX_AFFILIATE_LEVEL_HOPS with cycle protection.
 */
export async function getAffiliateLevel(userId: string): Promise<AffiliateLevelInfo> {
  if (!userId) {
    return formatAffiliateLevel(0);
  }

  let depth = 0;
  let currentId: string | null = userId;
  const visited = new Set<string>();

  while (currentId && depth < MAX_AFFILIATE_LEVEL_HOPS) {
    if (visited.has(currentId)) {
      break;
    }
    visited.add(currentId);

    const record: { id: string; referredById: string | null } | null =
      await prisma.user.findUnique({
        where: { id: currentId },
        select: { id: true, referredById: true },
      });

    if (!record || !record.referredById) {
      break;
    }

    if (visited.has(record.referredById)) {
      break;
    }

    depth += 1;
    currentId = record.referredById;
  }

  return formatAffiliateLevel(depth);
}

/**
 * Builds the public recruitment URL for an affiliate code on agent.topiphy.com.
 */
export function buildAffiliateRecruitmentUrl(code: string): string {
  const cleanCode = code.trim().replace(/^\/+|\/+$/g, "");
  return `https://${AGENT_DOMAIN}/${cleanCode}`;
}

/**
 * Builds the public storefront URL based on whether the owner is a sub-agent.
 * Sub-agents use buydata.topiphy.com/<slug>; main agents use topiphy.com/<slug>.
 */
export function buildStorefrontUrl(slug: string, isSubAgent: boolean): string {
  const cleanSlug = slug.trim().replace(/^\/+|\/+$/g, "");
  const domain = isSubAgent ? SUB_AGENT_STOREFRONT_DOMAIN : MAIN_STOREFRONT_DOMAIN;
  return `https://${domain}/${cleanSlug}`;
}
