// Small HTTP helpers shared by the routes. Errors keep FastAPI's shape ({"detail": ...}) so the site needs no change.

export class HttpError extends Error {
  constructor(public status: number, public detail: string | Record<string, unknown>, public headers: Record<string, string> = {}) {
    super(typeof detail === "string" ? detail : String(detail.message ?? status));
  }
}

export type User = { id: string; email: string | null; name: string | null; plan: string | null };
