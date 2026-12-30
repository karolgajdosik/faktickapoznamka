import type { APIRoute } from "astro";
import { currentIds } from "../../lib/data";
import { C, frame, png, hallSvg } from "../../lib/og";
export const GET: APIRoute = () => png(frame(`
  <text x="64" y="260" font-size="60" font-weight="800" fill="${C.text}">Čo sa mení</text>
  <text x="64" y="334" font-size="60" font-weight="800" fill="${C.text}">od 1. januára 2027</text>
  <text x="64" y="400" font-size="28" font-weight="400" fill="${C.muted}">Nové sumy a pravidlá a kto za ne hlasoval</text>
  ${hallSvg({ ids: [...currentIds], x: 712, y: 250, w: 440 })}
`));
