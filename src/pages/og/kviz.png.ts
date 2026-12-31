import type { APIRoute } from "astro";
import { C, frame, png, svetla } from "../../lib/og";
export const GET: APIRoute = () => png(frame(`
  <text x="64" y="270" font-size="68" font-weight="800" letter-spacing="-2" fill="${C.text}">Rozsvieťte</text>
  <text x="64" y="350" font-size="68" font-weight="800" letter-spacing="-2" fill="#ffd27a">sálu</text>
  <text x="64" y="430" font-size="30" font-weight="400" fill="${C.muted}">Desať otázok o poslancoch</text>
  <text x="64" y="470" font-size="30" font-weight="400" fill="${C.muted}">a parlamente, každý mesiac nové</text>
  ${svetla(105, 620, 205, 520)}
`));
