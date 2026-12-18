import crypto from "crypto";
import { isValidWardEmail } from "@/lib/wardEmail";

export function getConfiguredAdminEmails() {
  const configuredEmails = process.env.ADMIN_EMAIL;
  if (typeof configuredEmails !== "string") return null;

  const emails = configuredEmails.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);
  return emails.length && emails.every(isValidWardEmail) ? emails : null;
}

export function verifySuperAdminSignupSecret(candidate) {
  const configuredSecret = process.env.SUPER_ADMIN_SIGNUP_SECRET;
  if (typeof candidate !== "string" || !configuredSecret || configuredSecret.length < 32) return false;
  const candidateBuffer = Buffer.from(candidate);
  const configuredBuffer = Buffer.from(configuredSecret);
  return candidateBuffer.length === configuredBuffer.length && crypto.timingSafeEqual(candidateBuffer, configuredBuffer);
}
