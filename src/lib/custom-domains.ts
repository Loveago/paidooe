import dns from "node:dns/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export const VPS_PUBLIC_IP = (process.env.VPS_PUBLIC_IP || "5.183.35.186").trim();
export const CUSTOM_DOMAIN_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes between Certbot attempts
export const PROVISION_SCRIPT_PATH =
  process.env.DOMAIN_PROVISION_SCRIPT || "/usr/local/bin/toppify-domain-provision";

// Strict RFC-style hostname regex: lowercase letters, digits, hyphens, dot-separated labels, TLD >= 2 chars
const DOMAIN_REGEX =
  /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

const SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

const IPV4_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$/;

// Domains (and all subdomains under them) that can never be claimed by a storefront
const RESERVED_DOMAINS = [
  "topiphy.com",
  "topit9.com",
  "localhost",
  "local",
  "internal",
  "example.com",
  "example.org",
  "example.net",
  "tsk05.net",
  "bigwindatagh.com",
  "etopupgh.com",
];

// Common Cloudflare proxy IPv4 prefixes (to warn users to switch orange cloud -> grey cloud)
const CLOUDFLARE_PREFIXES = [
  "104.16.", "104.17.", "104.18.", "104.19.", "104.20.", "104.21.", "104.22.", "104.23.",
  "104.24.", "104.25.", "104.26.", "104.27.", "104.28.", "104.29.", "104.30.", "104.31.",
  "172.64.", "172.65.", "172.66.", "172.67.", "172.68.", "172.69.", "172.70.", "172.71.",
  "162.158.", "162.159.", "188.114.", "198.41.",
];

export function normalizeCustomDomain(raw: string): string {
  let d = String(raw || "").trim().toLowerCase();
  // Reject explicit dangerous shell characters BEFORE stripping anything
  if (/[;&|`$(){}[\]<>'"\\*~\s]/.test(d)) {
    return d;
  }
  d = d.replace(/^https?:\/\//, "");
  d = d.replace(/[/?#].*$/, "");
  d = d.replace(/:\d+$/, "");
  d = d.replace(/\.+$/, "");
  if (d.startsWith("www.")) {
    d = d.slice(4);
  }
  return d;
}

export function isReservedDomain(domain: string): boolean {
  const lower = domain.toLowerCase();
  return RESERVED_DOMAINS.some((r) => lower === r || lower.endsWith(`.${r}`));
}

export function isValidStorefrontSlug(slug: string): boolean {
  return typeof slug === "string" && SLUG_REGEX.test(slug);
}

export function validateCustomDomain(
  raw: string
): { ok: true; domain: string } | { ok: false; error: string } {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Please enter a domain name (for example: myshop.com)." };
  }
  if (/[;&|`$(){}[\]<>'"\\*?~\s]/.test(trimmed)) {
    return { ok: false, error: "Domain contains invalid characters." };
  }
  if (trimmed.includes("@")) {
    return { ok: false, error: "Enter a domain name, not an email address." };
  }

  const domain = normalizeCustomDomain(trimmed);

  if (IPV4_REGEX.test(domain) || domain.includes(":")) {
    return { ok: false, error: "IP addresses are not allowed. Enter a domain name like myshop.com." };
  }
  if (!DOMAIN_REGEX.test(domain)) {
    return {
      ok: false,
      error: "Enter a valid domain name (letters, numbers, and hyphens only — e.g. myshop.com).",
    };
  }
  if (isReservedDomain(domain)) {
    return {
      ok: false,
      error: "This domain is reserved and cannot be connected to a storefront.",
    };
  }
  return { ok: true, domain };
}

export function isLikelyCloudflareProxyIp(ip: string): boolean {
  return CLOUDFLARE_PREFIXES.some((prefix) => ip.startsWith(prefix));
}

export interface DnsCheckResult {
  apexOk: boolean;
  wwwOk: boolean;
  apexIps: string[];
  wwwIps: string[];
  cloudflareProxyDetected: boolean;
  error?: string;
}

export async function checkCustomDomainDns(
  domain: string,
  expectedIp: string = VPS_PUBLIC_IP
): Promise<DnsCheckResult> {
  const check = validateCustomDomain(domain);
  if (!check.ok) {
    return {
      apexOk: false,
      wwwOk: false,
      apexIps: [],
      wwwIps: [],
      cloudflareProxyDetected: false,
      error: check.error,
    };
  }

  const resolveSafe = async (host: string): Promise<string[]> => {
    try {
      const ips = await dns.resolve4(host);
      return Array.isArray(ips) ? ips : [];
    } catch {
      return [];
    }
  };

  const [apexIps, wwwIps] = await Promise.all([
    resolveSafe(check.domain),
    resolveSafe(`www.${check.domain}`),
  ]);

  const apexOk = apexIps.includes(expectedIp);
  const wwwOk = wwwIps.includes(expectedIp);
  const allIps = [...apexIps, ...wwwIps];
  const cloudflareProxyDetected =
    !apexOk && allIps.some((ip) => isLikelyCloudflareProxyIp(ip));

  if (!apexOk) {
    if (cloudflareProxyDetected) {
      return {
        apexOk,
        wwwOk,
        apexIps,
        wwwIps,
        cloudflareProxyDetected: true,
        error:
          "Cloudflare Proxy (orange cloud) is turned ON. Please switch it to DNS only (grey cloud) in Cloudflare, wait 1–2 minutes, and click Verify again.",
      };
    }
    if (apexIps.length === 0) {
      return {
        apexOk,
        wwwOk,
        apexIps,
        wwwIps,
        cloudflareProxyDetected: false,
        error: `No A record found for ${check.domain}. Point @ (and www) to ${expectedIp} in your DNS settings and try again.`,
      };
    }
    return {
      apexOk,
      wwwOk,
      apexIps,
      wwwIps,
      cloudflareProxyDetected: false,
      error: `${check.domain} currently points to ${apexIps.join(", ")} instead of ${expectedIp}. Update your A record and try again.`,
    };
  }

  return {
    apexOk,
    wwwOk,
    apexIps,
    wwwIps,
    cloudflareProxyDetected: false,
  };
}

export interface ProvisionResult {
  ok: boolean;
  sslDomains?: string[];
  expiresAt?: string | null;
  error?: string;
}

/**
 * Safely invokes the root-owned provisioning script using execFile (NO shell!).
 */
export async function provisionCustomDomainOnVps(
  domain: string,
  slug: string,
  includeWww: boolean
): Promise<ProvisionResult> {
  const valid = validateCustomDomain(domain);
  if (!valid.ok) return { ok: false, error: valid.error };
  if (!isValidStorefrontSlug(slug)) {
    return { ok: false, error: "Invalid storefront slug format." };
  }

  const secret = process.env.NGINX_DOMAIN_SECRET || "";
  if (!secret || secret.length < 16) {
    return {
      ok: false,
      error: "Server is missing NGINX_DOMAIN_SECRET configuration. Please contact support.",
    };
  }

  const wwwFlag = includeWww ? "with-www" : "apex-only";

  try {
    const { stdout } = await execFileAsync(
      PROVISION_SCRIPT_PATH,
      ["provision", valid.domain, slug, wwwFlag],
      {
        timeout: 90_000,
        env: {
          NODE_ENV: process.env.NODE_ENV,
          PATH: "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
          NGINX_DOMAIN_SECRET: secret,
          CERTBOT_EMAIL: process.env.CERTBOT_EMAIL || "admin@topiphy.com",
        },
      }
    );

    const parsed = JSON.parse((stdout || "").trim().split("\n").pop() || "{}");
    if (parsed?.ok) {
      return {
        ok: true,
        sslDomains: Array.isArray(parsed.sslDomains) ? parsed.sslDomains : [valid.domain],
        expiresAt: parsed.expiresAt ?? null,
      };
    }
    return {
      ok: false,
      error: parsed?.error || "SSL provisioning failed. Our main site was NOT affected.",
    };
  } catch (err: any) {
    const stderr = String(err?.stderr || err?.message || "").slice(0, 400);
    return {
      ok: false,
      error: stderr || "Could not provision SSL certificate. Our main site was NOT affected.",
    };
  }
}

export async function removeCustomDomainOnVps(domain: string): Promise<{ ok: boolean; error?: string }> {
  const valid = validateCustomDomain(domain);
  if (!valid.ok) return { ok: false, error: valid.error };

  try {
    await execFileAsync(PROVISION_SCRIPT_PATH, ["remove", valid.domain], {
      timeout: 30_000,
      env: {
        NODE_ENV: process.env.NODE_ENV,
        PATH: "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
      },
    });
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: String(err?.stderr || err?.message || "Failed to remove domain config.") };
  }
}
