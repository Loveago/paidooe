import { prisma } from "@/lib/prisma";
import { normalizeGhanaPhoneNumber } from "@/lib/phone-utils";

const BLOCKED_EMAILS_KEY = "deleted_account_blocked_emails";
const BLOCKED_PHONES_KEY = "deleted_account_blocked_phones";

function normalizeEmail(raw?: string | null): string {
  return (raw || "").trim().toLowerCase();
}

function normalizePhoneKeys(raw?: string | null): string[] {
  const trimmed = (raw || "").trim();
  if (!trimmed) return [];
  const digits = trimmed.replace(/\D/g, "");
  const canonical = normalizeGhanaPhoneNumber(trimmed);
  const set = new Set<string>();
  if (canonical) set.add(canonical);
  if (digits.length >= 9) set.add(digits.slice(-9));
  return Array.from(set);
}

async function readStringList(key: string): Promise<string[]> {
  const row = await prisma.systemSetting.findUnique({
    where: { key },
    select: { value: true },
  });
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      : [];
  } catch {
    return [];
  }
}

async function writeStringList(key: string, list: string[]): Promise<void> {
  const unique = Array.from(new Set(list));
  await prisma.systemSetting.upsert({
    where: { key },
    create: { key, value: JSON.stringify(unique) },
    update: { value: JSON.stringify(unique) },
  });
}

/**
 * Permanently blocks emails and phone numbers belonging to deleted accounts
 * so those details cannot be used to register a new account.
 */
export async function recordDeletedAccounts(
  users: Array<{ email?: string | null; phone?: string | null }>
): Promise<void> {
  if (users.length === 0) return;

  const [existingEmails, existingPhones] = await Promise.all([
    readStringList(BLOCKED_EMAILS_KEY),
    readStringList(BLOCKED_PHONES_KEY),
  ]);

  const emailSet = new Set(existingEmails.map((e) => e.toLowerCase()));
  const phoneSet = new Set(existingPhones);

  let emailsChanged = false;
  let phonesChanged = false;

  for (const u of users) {
    const em = normalizeEmail(u.email);
    if (em && !emailSet.has(em)) {
      emailSet.add(em);
      emailsChanged = true;
    }
    for (const pKey of normalizePhoneKeys(u.phone)) {
      if (!phoneSet.has(pKey)) {
        phoneSet.add(pKey);
        phonesChanged = true;
      }
    }
  }

  await Promise.all([
    emailsChanged ? writeStringList(BLOCKED_EMAILS_KEY, Array.from(emailSet)) : Promise.resolve(),
    phonesChanged ? writeStringList(BLOCKED_PHONES_KEY, Array.from(phoneSet)) : Promise.resolve(),
  ]);
}

/**
 * Checks whether an email or phone number belongs to a previously deleted account.
 */
export async function isDeletedAccountBlocked(opts: {
  email?: string | null;
  phone?: string | null;
}): Promise<{ blockedEmail: boolean; blockedPhone: boolean }> {
  const em = normalizeEmail(opts.email);
  const pKeys = normalizePhoneKeys(opts.phone);

  const [blockedEmails, blockedPhones] = await Promise.all([
    em ? readStringList(BLOCKED_EMAILS_KEY) : Promise.resolve([]),
    pKeys.length > 0 ? readStringList(BLOCKED_PHONES_KEY) : Promise.resolve([]),
  ]);

  const blockedEmail = em
    ? blockedEmails.some((e) => e.toLowerCase() === em)
    : false;
  const phoneSet = new Set(blockedPhones);
  const blockedPhone = pKeys.some((k) => phoneSet.has(k));

  return { blockedEmail, blockedPhone };
}
