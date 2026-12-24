import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { sendArkeselSms, getArkeselConfig } from "@/lib/arkesel";

export interface SavedMomoAccount {
  id: string;
  phoneNumber: string;
  network: "MTN" | "TELECEL" | "AIRTELTIGO";
  accountName: string;
  isDefault: boolean;
  verifiedAt: string;
}

interface StoredMomoOtp {
  phone: string;
  codeHash: string;
  expiresAt: string;
  attempts: number;
}

const OTP_EXPIRY_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;

function getAuthSecret(): string {
  return process.env.AUTH_SECRET || "dev-insecure-secret-change-me-replace-in-prod";
}

function hashMomoOtp(userId: string, phone: string, code: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(`MOMO_SAVE:${userId}:${phone}:${code}`)
    .digest("hex");
}

function accountsKey(userId: string): string {
  return `saved_momo_accounts:${userId}`;
}

function otpKey(userId: string): string {
  return `momo_otp:${userId}`;
}

export function normalizeMomoPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("233") && digits.length === 12) {
    return "0" + digits.slice(3);
  }
  return digits.slice(0, 10);
}

export async function getSavedMomoAccounts(userId: string): Promise<SavedMomoAccount[]> {
  const row = await prisma.systemSetting.findUnique({ where: { key: accountsKey(userId) } });
  if (!row?.value) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveMomoAccounts(userId: string, accounts: SavedMomoAccount[]): Promise<void> {
  await prisma.systemSetting.upsert({
    where: { key: accountsKey(userId) },
    update: { value: JSON.stringify(accounts) },
    create: { key: accountsKey(userId), value: JSON.stringify(accounts) },
  });
}

export function makeMomoAccountId(): string {
  return `momo_${randomBytes(6).toString("hex")}`;
}

export async function createAndSendMomoOtp(
  userId: string,
  rawPhone: string
): Promise<{ success: boolean; error?: string; devCode?: string }> {
  const phone = normalizeMomoPhone(rawPhone);
  if (!/^0\d{9}$/.test(phone)) {
    return { success: false, error: "Enter a valid 10-digit Ghanaian phone number." };
  }

  const cfg = await getArkeselConfig();
  if (!cfg.enabled || !cfg.apiKey) {
    return {
      success: false,
      error: "SMS OTP service is not configured. Please contact the administrator.",
    };
  }

  const code = randomInt(100000, 1000000).toString();
  const payload: StoredMomoOtp = {
    phone,
    codeHash: hashMomoOtp(userId, phone, code),
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000).toISOString(),
    attempts: 0,
  };

  await prisma.systemSetting.upsert({
    where: { key: otpKey(userId) },
    update: { value: JSON.stringify(payload) },
    create: { key: otpKey(userId), value: JSON.stringify(payload) },
  });

  const brandSetting = await prisma.systemSetting.findUnique({ where: { key: "site_name" } });
  const brandName = brandSetting?.value?.trim() || "Toppify";

  const smsRes = await sendArkeselSms({
    to: phone,
    userId,
    message: `Your ${brandName} MoMo verification code is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes. Do not share this code.`,
  });

  if (!smsRes.success) {
    await prisma.systemSetting.deleteMany({ where: { key: otpKey(userId) } });
    return { success: false, error: smsRes.error || "Failed to send SMS OTP code." };
  }

  return { success: true };
}

export async function verifyMomoOtp(
  userId: string,
  rawPhone: string,
  rawCode: string
): Promise<{ valid: boolean; error?: string }> {
  const phone = normalizeMomoPhone(rawPhone);
  const code = rawCode.replace(/\D/g, "");
  if (code.length !== 6) {
    return { valid: false, error: "Enter the 6-digit OTP code." };
  }

  const row = await prisma.systemSetting.findUnique({ where: { key: otpKey(userId) } });
  if (!row?.value) {
    return { valid: false, error: "No active OTP found. Please request a new code." };
  }

  let stored: StoredMomoOtp;
  try {
    stored = JSON.parse(row.value) as StoredMomoOtp;
  } catch {
    return { valid: false, error: "Invalid OTP state. Please request a new code." };
  }

  if (stored.phone !== phone) {
    return { valid: false, error: "OTP was sent to a different phone number. Request a new code." };
  }

  if (new Date(stored.expiresAt).getTime() <= Date.now()) {
    await prisma.systemSetting.deleteMany({ where: { key: otpKey(userId) } });
    return { valid: false, error: "OTP code has expired. Please request a new code." };
  }

  if (stored.attempts >= MAX_OTP_ATTEMPTS) {
    await prisma.systemSetting.deleteMany({ where: { key: otpKey(userId) } });
    return { valid: false, error: "Too many invalid attempts. Please request a new code." };
  }

  const expected = hashMomoOtp(userId, phone, code);
  const a = Buffer.from(stored.codeHash, "hex");
  const b = Buffer.from(expected, "hex");
  const match = a.length === b.length && timingSafeEqual(a, b);

  if (!match) {
    stored.attempts += 1;
    await prisma.systemSetting.update({
      where: { key: otpKey(userId) },
      data: { value: JSON.stringify(stored) },
    });
    return { valid: false, error: "Invalid OTP code. Please check and try again." };
  }

  await prisma.systemSetting.deleteMany({ where: { key: otpKey(userId) } });
  return { valid: true };
}
