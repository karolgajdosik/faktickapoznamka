import type { APIRoute } from "astro";
import { monolitMeta } from "../../lib/monolit-data";
export const GET: APIRoute = () => new Response(JSON.stringify(monolitMeta()), { headers: { "content-type": "application/json" } });
