"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { tryCreateSupabaseBrowserClient } from "@/lib/supabase/client";
import { SupabaseSetupNotice } from "@/components/shared/SupabaseSetupNotice";
import { hasStaffRoleFromRows, isStaffRole } from "@/lib/auth/staff";
import {
  checkLoginRateLimitAction,
  clearLoginRateLimitAction,
  recordFailedLoginAttemptAction,
} from "@/server/auth/login-rate-limit";

export function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/admin";
  const unauthorized = searchParams.get("error") === "unauthorized";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(
    unauthorized
      ? "You do not have access to the admin dashboard."
      : searchParams.get("error") === "reset_expired"
        ? "That reset link has expired. Request a new one below."
        : ""
  );
  const [notice] = useState(
    searchParams.get("reset") === "success" ? "Password updated. Sign in with your new password." : ""
  );
  const [loading, setLoading] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((prev) => {
        const next = prev - 1;
        if (next <= 0) {
          setError("");
          return 0;
        }
        setError(
          `Too many login attempts. Please wait ${formatLockout(next)} before trying again.`
        );
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  const formatLockout = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  };

  const supabase = tryCreateSupabaseBrowserClient();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || lockoutSeconds > 0) return;

    setLoading(true);
    setError("");

    const rateCheck = await checkLoginRateLimitAction(email, "admin");
    if (!rateCheck.allowed) {
      setLoading(false);
      setLockoutSeconds(rateCheck.retryAfterSeconds);
      setError(
        `Too many login attempts. Please wait ${formatLockout(rateCheck.retryAfterSeconds)} before trying again.`
      );
      return;
    }

    const { data, error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (signInError) {
      setLoading(false);
      const attemptResult = await recordFailedLoginAttemptAction(email, "admin");
      if (attemptResult.locked) {
        setLockoutSeconds(attemptResult.retryAfterSeconds);
        setError(
          `Too many login attempts. Please wait ${formatLockout(attemptResult.retryAfterSeconds)} before trying again.`
        );
      } else {
        setError(signInError.message);
      }
      return;
    }

    await clearLoginRateLimitAction(email, "admin");

    const metadataRole = data.user?.app_metadata?.role;
    let isStaff = typeof metadataRole === "string" && isStaffRole(metadataRole);

    if (!isStaff && data.user) {
      const { data: roles } = await supabase
        .from("user_roles")
        .select("roles(name)")
        .eq("user_id", data.user.id);

      isStaff = hasStaffRoleFromRows(roles);
    }

    setLoading(false);

    if (!isStaff) {
      await supabase.auth.signOut();
      setError("This account does not have admin access.");
      return;
    }

    const sessionResponse = await fetch("/api/auth/admin/session", { method: "POST" });
    if (!sessionResponse.ok) {
      await supabase.auth.signOut();
      setError("Unable to start admin session. Please try again.");
      return;
    }

    router.push(callbackUrl.startsWith("/admin") ? callbackUrl : "/admin");
    router.refresh();
  }

  if (!supabase) {
    return <SupabaseSetupNotice />;
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-navy">Admin email</label>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            placeholder="admin@jalals.com"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <label className="block text-sm font-medium text-navy">Password</label>
            <Link
              href="/forgot-password?portal=admin"
              className="text-xs font-medium text-navy hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </div>
        {notice && <p className="text-sm text-emerald">{notice}</p>}
        {error && <p className="text-sm text-red">{error}</p>}
        <Button type="submit" className="w-full" disabled={loading || lockoutSeconds > 0}>
          {loading ? "Signing in..." : "Sign in to dashboard"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Customer account?{" "}
        <Link href="/login" className="text-navy hover:underline">
          Store sign in
        </Link>
      </p>
    </>
  );
}
