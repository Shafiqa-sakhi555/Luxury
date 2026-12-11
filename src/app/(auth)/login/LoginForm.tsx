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

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/account";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(
    searchParams.get("error") === "reset_expired"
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

    const rateCheck = await checkLoginRateLimitAction(email, "customer");
    if (!rateCheck.allowed) {
      setLoading(false);
      setLockoutSeconds(rateCheck.retryAfterSeconds);
      setError(
        `Too many login attempts. Please wait ${formatLockout(rateCheck.retryAfterSeconds)} before trying again.`
      );
      return;
    }
    
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    
    setLoading(false);
    if (error) {
      const attemptResult = await recordFailedLoginAttemptAction(email, "customer");
      if (attemptResult.locked) {
        setLockoutSeconds(attemptResult.retryAfterSeconds);
        setError(
          `Too many login attempts. Please wait ${formatLockout(attemptResult.retryAfterSeconds)} before trying again.`
        );
      } else {
        setError(error.message);
      }
      return;
    }

    await clearLoginRateLimitAction(email, "customer");

    if (data.user) {
      const metadataRole = data.user.app_metadata?.role;
      let isStaff = typeof metadataRole === "string" && isStaffRole(metadataRole);

      if (!isStaff) {
        const { data: roles } = await supabase
          .from("user_roles")
          .select("roles(name)")
          .eq("user_id", data.user.id);

        isStaff = hasStaffRoleFromRows(roles);
      }

      if (callbackUrl.startsWith("/admin")) {
        if (isStaff) {
          const sessionResponse = await fetch("/api/auth/admin/session", { method: "POST" });
          if (!sessionResponse.ok) {
            await supabase.auth.signOut();
            router.push("/admin/login?error=unauthorized");
            router.refresh();
            return;
          }
          router.push(callbackUrl);
        } else {
          await supabase.auth.signOut();
          router.push("/admin/login?error=unauthorized");
        }
      } else if (isStaff && (callbackUrl === "/" || callbackUrl === "/account")) {
        const sessionResponse = await fetch("/api/auth/admin/session", { method: "POST" });
        if (!sessionResponse.ok) {
          await supabase.auth.signOut();
          router.push("/admin/login?error=unauthorized");
          router.refresh();
          return;
        }
        router.push("/admin");
      } else {
        await fetch("/api/cart", { credentials: "same-origin" }).catch(() => undefined);
        router.push(callbackUrl);
      }
    } else {
      router.push(callbackUrl);
    }
    
    router.refresh();
  }

  if (!supabase) {
    return <SupabaseSetupNotice />;
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-navy">Email</label>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between gap-3">
            <label className="block text-sm font-medium text-navy">Password</label>
            <Link href="/forgot-password" className="text-xs font-medium text-navy hover:underline">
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
          {loading ? "Signing in..." : "Sign in"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        No account?{" "}
        <Link href={`/register?callbackUrl=${encodeURIComponent(callbackUrl)}`} className="text-navy hover:underline">
          Register
        </Link>
      </p>
    </>
  );
}
