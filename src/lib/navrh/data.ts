// Shared loader for the design previews (/navrh/): reuses the Monolit data (built per deploy).
export type Meta = {
  seats: number; clubs: { n: string; nez: boolean; i: number }[]; mps: [string, string, number][];
  occ: [number, number, number][][];
  votes: { id: number[]; t: string[]; s: number[]; n: number[]; h: string[]; c: string[]; p: number[] };
};
export async function loadTerm() {
  const [meta, cells] = await Promise.all([
    fetch("/monolit/data.json").then((r) => r.json() as Promise<Meta>),
    fetch("/monolit/cells.bin").then(async (r) => new Uint8Array(await new Response(r.body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())),
  ]);
  const S = meta.seats, T = meta.votes.id.length;
  const occAt = (seat: number, t: number) => { for (const [m, a, b] of meta.occ[seat]) if (t >= a && t <= b) return m; return -1; };
  return { meta, cells, S, T, occAt };
}
export const CLUB_DARK = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#9887ef", "#0aac23"];
export const clubHex = (meta: Meta, c: number) => { const k = meta.clubs[c]; return !k || k.nez || k.i < 0 ? "#9aa4b6" : CLUB_DARK[k.i % 7]; };
export const fmtDay = (t: string) => { const [y, m, d] = t.slice(0, 10).split("-").map(Number); return `${d}. ${m}. ${y}`; };
export const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
