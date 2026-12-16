// Small helpers shared by the Prospect Finder edge functions (Deno only).

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const clean = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((n) => n.toString(16).padStart(2, "0")).join("");
}

export function clientIp(request: Request): string {
  return request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
}

const DEFAULT_TURNSTILE_HOSTNAMES = ["aimsmartsolutions.tech", "www.aimsmartsolutions.tech", "aidemolab.github.io", "localhost"];

export async function verifyTurnstile(secret: string, token: string, ip: string): Promise<boolean> {
  if (!token) return false;
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip !== "unknown") form.append("remoteip", ip);
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const result = await response.json();
    if (result?.success !== true) return false;
    const hostnames = (Deno.env.get("TURNSTILE_HOSTNAMES")?.split(",").map((h) => h.trim()).filter(Boolean)) ?? DEFAULT_TURNSTILE_HOSTNAMES;
    return hostnames.includes(result.hostname);
  } catch {
    return false;
  }
}

// Calls the database through PostgREST with the service role key (never sent to the browser).
export function database(supabaseUrl: string, serviceKey: string) {
  const headers = { "Content-Type": "application/json", apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  return {
    async rpc(fn: string, args: unknown): Promise<unknown> {
      try {
        const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, { method: "POST", headers, body: JSON.stringify(args) });
        return response.ok ? await response.json() : null;
      } catch {
        return null;
      }
    },
    async insert(table: string, rows: unknown, upsert = false): Promise<Record<string, unknown>[] | null> {
      try {
        const response = await fetch(`${supabaseUrl}/rest/v1/${table}`, {
          method: "POST",
          headers: { ...headers, Prefer: `return=representation${upsert ? ",resolution=merge-duplicates" : ""}` },
          body: JSON.stringify(rows),
        });
        return response.ok ? await response.json() : null;
      } catch {
        return null;
      }
    },
  };
}
