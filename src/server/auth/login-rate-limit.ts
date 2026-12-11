"use server";

import { headers } from "next/headers";

const WINDOW_MS = 60 * 1000; // 1 minute
const MAX_ATTEMPTS = 3;
const LOCKOUT_MS = 2 * 60 * 1000; // 2 minutes

interface RateLimitEntry {
  attempts: number[];
  lockedUntil: number | null;
}

const globalForRateLimit = globalThis as unknown as {
  __loginRateLimitStore?: Map<string, RateLimitEntry>;
};

const store =
  globalForRateLimit.__loginRateLimitStore ??
  new Map<string, RateLimitEntry>();

if (!globalForRateLimit.__loginRateLimitStore) {
  globalForRateLimit.__loginRateLimitStore = store;
}

async function getClientKey(email: string, scope: "customer" | "admin"): Promise<string> {
  const headerList = await headers();
  const forwardedFor = headerList.get("x-forwarded-for");
  const realIp = headerList.get("x-real-ip");
  const ip = forwardedFor?.split(",")[0]?.trim() || realIp?.trim() || "unknown";
  const normalizedEmail = email.trim().toLowerCase() || "anonymous";
  return `${scope}:${ip}:${normalizedEmail}`;
}

export async function checkLoginRateLimitAction(
  email: string,
  scope: "customer" | "admin"
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const key = await getClientKey(email, scope);
  const now = Date.now();
  const entry = store.get(key);

  if (!entry) {
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (entry.lockedUntil && entry.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
    };
  }

  // Lockout expired
  if (entry.lockedUntil && entry.lockedUntil <= now) {
    store.delete(key);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

export async function recordFailedLoginAttemptAction(
  email: string,
  scope: "customer" | "admin"
): Promise<{ locked: boolean; retryAfterSeconds: number; remainingAttempts: number }> {
  const key = await getClientKey(email, scope);
  const now = Date.now();
  const entry = store.get(key) ?? { attempts: [], lockedUntil: null };

  // If already locked, return remaining lockout
  if (entry.lockedUntil && entry.lockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000),
      remainingAttempts: 0,
    };
  }

  // Keep only attempts within the 1-minute window
  const recentAttempts = entry.attempts.filter((ts) => now - ts < WINDOW_MS);
  recentAttempts.push(now);

  if (recentAttempts.length >= MAX_ATTEMPTS) {
    const lockedUntil = now + LOCKOUT_MS;
    store.set(key, { attempts: [], lockedUntil });
    return {
      locked: true,
      retryAfterSeconds: Math.ceil(LOCKOUT_MS / 1000),
      remainingAttempts: 0,
    };
  }

  store.set(key, { attempts: recentAttempts, lockedUntil: null });
  return {
    locked: false,
    retryAfterSeconds: 0,
    remainingAttempts: MAX_ATTEMPTS - recentAttempts.length,
  };
}

export async function clearLoginRateLimitAction(
  email: string,
  scope: "customer" | "admin"
): Promise<void> {
  const key = await getClientKey(email, scope);
  store.delete(key);
}
