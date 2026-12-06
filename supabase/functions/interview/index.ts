// Entry point of the `interview` Edge Function. All routes live in handler.ts (imported directly by the tests).
import { handle } from "./handler.ts";

Deno.serve(handle);
