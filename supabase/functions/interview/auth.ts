// Supabase Auth: `Authorization: Bearer <access_token>` from the site's logged-in session.
// Asymmetric tokens (ES256/RS256) are checked against the project's JWKS; HS256 only if JWT_SECRET is set.

import { createRemoteJWKSet, decodeProtectedHeader, type JWTPayload, jwtVerify } from "jose";
import { settings } from "./config.ts";
import { HttpError, type User } from "./http.ts";

const ASYMMETRIC = ["ES256", "ES384", "RS256", "RS384", "RS512", "EdDSA"];
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

function bearer(req: Request): string | null {
  const h = req.headers.get("authorization") ?? "";
  return h.toLowerCase().startsWith("bearer ") ? h.slice(7).trim() || null : null;
}

export async function verifyToken(token: string): Promise<User> {
  let payload: JWTPayload;
  try {
    const alg = decodeProtectedHeader(token).alg ?? "";
    const opts = { audience: settings.jwtAudience || undefined, clockTolerance: 30, requiredClaims: ["sub", "exp"] };
    if (ASYMMETRIC.includes(alg)) {
      jwks ??= createRemoteJWKSet(new URL(settings.jwksUrl), { cooldownDuration: 60_000, cacheMaxAge: 3_600_000 });
      ({ payload } = await jwtVerify(token, jwks, { ...opts, algorithms: [alg] }));
    } else if (alg === "HS256" && settings.jwtSecret) {
      ({ payload } = await jwtVerify(token, new TextEncoder().encode(settings.jwtSecret), { ...opts, algorithms: ["HS256"] }));
    } else {
      throw new Error(`unsupported token algorithm ${alg}`);
    }
  } catch {
    throw new HttpError(401, "Invalid or expired session, please log in again");
  }
  const sub = String(payload.sub ?? "").trim();
  if (!/^[0-9a-f-]{36}$/i.test(sub)) throw new HttpError(401, "Token has no valid subject");
  const meta = (payload.user_metadata ?? {}) as Record<string, unknown>;
  const app = (payload.app_metadata ?? {}) as Record<string, unknown>;
  const name = (meta.full_name ?? meta.name ?? payload.name ?? null) as string | null;
  const plan = (payload[settings.jwtPlanClaim] ?? app[settings.jwtPlanClaim] ?? null) as string | null;
  return {
    id: sub,
    email: typeof payload.email === "string" ? payload.email : null,
    name: name ? String(name).slice(0, 120) : null,
    plan: plan ? String(plan).toLowerCase() : null,
  };
}

export async function currentUser(req: Request): Promise<User> {
  const token = bearer(req);
  if (!token) throw new HttpError(401, "Login required", { "WWW-Authenticate": "Bearer" });
  return await verifyToken(token);
}
