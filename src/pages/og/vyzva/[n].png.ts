import type { APIRoute } from "astro";
import { C, frame, png, svetla } from "../../../lib/og";
export const getStaticPaths = () => Array.from({ length: 11 }, (_, n) => ({ params: { n: String(n) } }));
export const GET: APIRoute = ({ params }) => { const n = +params.n!; return png(frame(`
  <text x="64" y="330" font-size="190" font-weight="800" letter-spacing="-8" fill="#ffd27a">${n * 15}</text>
  <text x="64" y="396" font-size="44" font-weight="800" fill="${C.text}">zo 150 kresiel svieti</text>
  <text x="64" y="500" font-size="40" font-weight="800" fill="${C.text}">${n === 10 ? "Kto to zopakuje?" : "Kto rozsvieti viac?"}</text>
  <text x="64" y="552" font-size="28" font-weight="400" fill="${C.muted}">Kvíz o poslancoch a parlamente</text>
  ${svetla(n * 15, 640, 215, 500)}
`)); };
