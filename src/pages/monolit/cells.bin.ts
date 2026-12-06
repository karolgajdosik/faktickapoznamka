// gzip-compressed bytes (Cloudflare does not compress octet-streams); the page inflates them with DecompressionStream.
import type { APIRoute } from "astro";
import { monolitCells } from "../../lib/monolit-data";
export const GET: APIRoute = () => new Response(monolitCells(), { headers: { "content-type": "application/octet-stream" } });
