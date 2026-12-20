import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { normalizeSignupPhone } from "@/lib/validation";

const ARKESEL_ENDPOINT = "https://sms.arkesel.com/api/v2/sms/send";
const OTP_EXPIRY_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;

function getAuthSecret(): string {
  return process.env.AUTH_SECRET || "dev-insecure-secret-change-me-replace-in-prod";
}

function hashOtpCode(userId: string, phone: string, code: string, purpose: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(`${userId}:${phone}:${code}:${purpose}`)
    .digest("hex");
}

async function getSetting(key: string, fallback = ""): Promise<string> {
  const row = await prisma.systemSetting.findUnique({ where: { key } });
  return row?.value?.trim() || fallback;
}

export interface ArkeselConfig {
  enabled: boolean;
  apiKey: string;
  senderId: string;
  subAgentSenderId: string;
}

/** Reads Arkesel configuration from Admin SystemSettings with env fallbacks. */
export async function getArkeselConfig(): Promise<ArkeselConfig> {
  const [enabledRaw, dbKey, dbSender, dbSubAgentSender, siteName] = await Promise.all([
    getSetting("arkesel_enabled", "false"),
    getSetting("arkesel_api_key"),
    getSetting("arkesel_sender_id"),
    getSetting("arkesel_sub_agent_sender_id"),
    getSetting("site_name", "Toppify"),
  ]);

  const apiKey = dbKey || process.env.ARKESEL_API_KEY?.trim() || "";
  const rawSender = dbSender || process.env.ARKESEL_SENDER_ID?.trim() || siteName || "Toppify";
  const rawSubAgentSender =
    dbSubAgentSender || process.env.ARKESEL_SUB_AGENT_SENDER_ID?.trim() || "";
  // Arkesel Sender ID max length is 11 characters
  const senderId = rawSender.slice(0, 11);
  const subAgentSenderId = rawSubAgentSender.slice(0, 11);
  const enabled = enabledRaw === "true" && Boolean(apiKey);

  return { enabled, apiKey, senderId, subAgentSenderId };
}

/** Picks the sub-agent Sender ID when the user is a sub-agent (referredById is set). */
export async function resolveArkeselSenderIdForUser(
  userId?: string,
  config?: ArkeselConfig
): Promise<string> {
  const cfg = config || (await getArkeselConfig());
  if (!userId || !cfg.subAgentSenderId) {
    return cfg.senderId;
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { referredById: true },
  });
  return user?.referredById ? cfg.subAgentSenderId : cfg.senderId;
}

export async function isArkeselSmsVerificationActive(): Promise<boolean> {
  const cfg = await getArkeselConfig();
  return cfg.enabled && Boolean(cfg.apiKey);
}

/** Converts a local or international Ghana number to Arkesel format (e.g. 233575097872). */
export function toArkeselPhone(rawPhone: string): string {
  const local = normalizeSignupPhone(rawPhone);
  if (local.startsWith("0") && local.length === 10) {
    return `233${local.slice(1)}`;
  }
  return rawPhone.replace(/\D/g, "");
}

export async function sendArkeselSms(
  input: { to: string; message: string; userId?: string },
  overrides?: { apiKey?: string; senderId?: string }
): Promise<{ success: boolean; error?: string; messageId?: string }> {
  const cfg = await getArkeselConfig();
  const apiKey = overrides?.apiKey?.trim() || cfg.apiKey;
  const resolvedSender = overrides?.senderId?.trim()
    ? overrides.senderId.trim()
    : input.userId
      ? await resolveArkeselSenderIdForUser(input.userId, cfg)
      : cfg.senderId;
  const sender = (resolvedSender || "Toppify").slice(0, 11);

  if (!apiKey) {
    return { success: false, error: "Arkesel API key is not configured." };
  }

  const recipient = toArkeselPhone(input.to);
  if (!recipient || recipient.length < 10) {
    return { success: false, error: "Invalid recipient phone number." };
  }

  try {
    const res = await fetch(ARKESEL_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({
        sender,
        message: input.message,
        recipients: [recipient],
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.status === "error") {
      const msg =
        data?.message ||
        data?.error ||
        `Arkesel API returned HTTP ${res.status}`;
      return { success: false, error: String(msg) };
    }

    return {
      success: true,
      messageId: Array.isArray(data?.data) ? data.data[0]?.id : data?.data?.id,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || "Network error while contacting Arkesel SMS API.",
    };
  }
}

export type PhoneOtpPurpose = "SIGNUP" | "PASSWORD_RESET";

/** Creates a 6-digit OTP in DB and dispatches it via Arkesel SMS. */
export async function createAndSendPhoneOtp(input: {
  userId: string;
  phone: string;
  purpose: PhoneOtpPurpose;
}): Promise<{ success: boolean; error?: string }> {
  const normalizedPhone = normalizeSignupPhone(input.phone);
  const code = randomInt(100000, 1000000).toString();
  const codeHash = hashOtpCode(input.userId, normalizedPhone, code, input.purpose);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  // Invalidate any previous unconsumed OTPs for this user & purpose
  await prisma.phoneOtp.updateMany({
    where: {
      userId: input.userId,
      purpose: input.purpose,
      consumedAt: null,
    },
    data: { consumedAt: new Date() },
  });

  const record = await prisma.phoneOtp.create({
    data: {
      userId: input.userId,
      phone: normalizedPhone,
      codeHash,
      purpose: input.purpose,
      expiresAt,
    },
  });

  const brandName = await getSetting("site_name", "Toppify");
  const message =
    input.purpose === "SIGNUP"
      ? `Your ${brandName} verification code is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes. Do not share this code.`
      : `Your ${brandName} password reset code is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes. If you did not request this, ignore this message.`;

  const smsRes = await sendArkeselSms({ to: normalizedPhone, message, userId: input.userId });
  if (!smsRes.success) {
    await prisma.phoneOtp.update({
      where: { id: record.id },
      data: { consumedAt: new Date() },
    });
    return { success: false, error: smsRes.error || "Failed to send SMS verification code." };
  }

  return { success: true };
}

/** Verifies a 6-digit PhoneOtp code with attempt limiting and constant-time comparison. */
export async function verifyPhoneOtp(input: {
  userId?: string;
  phone?: string;
  code: string;
  purpose: PhoneOtpPurpose;
}): Promise<{ valid: boolean; userId?: string; error?: string }> {
  const cleanCode = input.code.replace(/\D/g, "");
  if (cleanCode.length !== 6) {
    return { valid: false, error: "Enter the 6-digit verification code." };
  }

  const normalizedPhone = input.phone ? normalizeSignupPhone(input.phone) : undefined;
  const where: any = {
    purpose: input.purpose,
    consumedAt: null,
  };
  if (input.userId) where.userId = input.userId;
  if (normalizedPhone) where.phone = normalizedPhone;

  const otp = await prisma.phoneOtp.findFirst({
    where,
    orderBy: { createdAt: "desc" },
  });

  if (!otp) {
    return { valid: false, error: "No active verification code found. Please request a new code." };
  }

  if (otp.expiresAt <= new Date()) {
    await prisma.phoneOtp.update({
      where: { id: otp.id },
      data: { consumedAt: new Date() },
    });
    return { valid: false, error: "Verification code has expired. Please request a new code." };
  }

  if (otp.attempts >= MAX_OTP_ATTEMPTS) {
    await prisma.phoneOtp.update({
      where: { id: otp.id },
      data: { consumedAt: new Date() },
    });
    return { valid: false, error: "Too many invalid attempts. Please request a new code." };
  }

  const expectedHash = hashOtpCode(otp.userId, otp.phone, cleanCode, input.purpose);
  const a = Buffer.from(otp.codeHash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  const match = a.length === b.length && timingSafeEqual(a, b);

  if (!match) {
    await prisma.phoneOtp.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
    });
    return { valid: false, error: "Invalid verification code. Please check and try again." };
  }

  await prisma.phoneOtp.update({
    where: { id: otp.id },
    data: { consumedAt: new Date() },
  });

  return { valid: true, userId: otp.userId };
}
