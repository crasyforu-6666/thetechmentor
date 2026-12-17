// Entry point of the `pay` Edge Function (routes in handler.ts).
import { handle } from "./handler.ts";

Deno.serve(handle);
