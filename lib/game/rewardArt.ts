/**
 * ÖDÜL SİMGELERİ — oyun evinin yan sütunlarındaki etkinlik düğmeleri
 * (2026-12 v10). 64×64 SVG; kontur yok: hacim tonlarla (açık üst yüz,
 * koyu yan yüz) verilir. Her simge kendi karosunun renginde (`TOOL_COLOR`)
 * çizilir; altın ve beyaz ortak.
 */

import { mix, tones } from "./gameArt";
import { TOOL_COLOR } from "./worldPalette";

export type RewardArtKey = "gift" | "wheel" | "chest" | "penalty" | "board" | "shop" | "more" | "starChest";

const G = { b: "#FFC83D", l: "#FFE08A", d: "#F0A000", dd: "#C27A00" };
const W = "#FFFFFF";

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;

const ART: Record<RewardArtKey, () => string> = {
  gift: () => {
    const t = tones(TOOL_COLOR.gift);
    return svg(`
      <ellipse cx="32" cy="57" rx="20" ry="3.5" fill="${t.dd}" opacity=".35"/>
      <rect x="13" y="29" width="38" height="27" rx="4" fill="${t.lll}"/>
      <rect x="32" y="29" width="19" height="27" rx="4" fill="${mix(t.lll, t.ll, 0.6)}"/>
      <rect x="10" y="21" width="44" height="11" rx="4" fill="${W}"/>
      <rect x="32" y="21" width="22" height="11" rx="4" fill="${t.lll}"/>
      <rect x="28" y="21" width="8" height="35" fill="${G.b}"/>
      <rect x="32" y="21" width="4" height="35" fill="${G.d}"/>
      <path d="M32 21 C24 8 12 12 18 19 C21 22 28 21 32 21Z" fill="${G.b}"/>
      <path d="M32 21 C40 8 52 12 46 19 C43 22 36 21 32 21Z" fill="${G.d}"/>
      <circle cx="32" cy="21" r="4" fill="${G.dd}"/>
      <rect x="14" y="24" width="10" height="3" rx="1.5" fill="${W}" opacity=".9"/>`);
  },
  wheel: () => {
    const t = tones(TOOL_COLOR.wheel);
    const seg = [W, G.b, t.lll, "#FF6B8A", W, G.b, t.lll, "#4ADE80"];
    const parts = seg
      .map((c, i) => {
        const a0 = ((i * 45 - 90) * Math.PI) / 180;
        const a1 = (((i + 1) * 45 - 90) * Math.PI) / 180;
        const x0 = (32 + 24 * Math.cos(a0)).toFixed(2);
        const y0 = (33 + 24 * Math.sin(a0)).toFixed(2);
        const x1 = (32 + 24 * Math.cos(a1)).toFixed(2);
        const y1 = (33 + 24 * Math.sin(a1)).toFixed(2);
        return `<path d="M32 33 L${x0} ${y0} A24 24 0 0 1 ${x1} ${y1}Z" fill="${c}"/>`;
      })
      .join("");
    return svg(`
      <rect x="27" y="50" width="10" height="9" rx="2" fill="${t.dd}"/>
      <rect x="20" y="56" width="24" height="5" rx="2.5" fill="${t.ddd}"/>
      <circle cx="32" cy="33" r="28" fill="${t.dd}"/>
      <circle cx="32" cy="33" r="27" fill="${G.b}"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
        const a = ((i * 45 - 67.5) * Math.PI) / 180;
        return `<circle cx="${(32 + 25.5 * Math.cos(a)).toFixed(2)}" cy="${(33 + 25.5 * Math.sin(a)).toFixed(2)}" r="1.4" fill="${W}"/>`;
      }).join("")}
      ${parts}
      <circle cx="32" cy="33" r="6" fill="${t.d}"/>
      <circle cx="32" cy="33" r="3" fill="${G.b}"/>
      <path d="M26 2 L38 2 L32 12Z" fill="${"#F04461"}"/>
      <path d="M32 2 L38 2 L32 12Z" fill="${"#C8203F"}"/>`);
  },
  chest: () => {
    const t = tones("#9A5A2B");
    return svg(`
      <ellipse cx="32" cy="58" rx="22" ry="3.5" fill="#000" opacity=".18"/>
      <rect x="9" y="30" width="46" height="27" rx="4" fill="${t.b}"/>
      <rect x="32" y="30" width="23" height="27" rx="4" fill="${t.d}"/>
      <path d="M9 30 C9 16 18 11 32 11 C46 11 55 16 55 30Z" fill="${t.l}"/>
      <path d="M32 11 C46 11 55 16 55 30 L32 30Z" fill="${t.b}"/>
      <rect x="9" y="28" width="46" height="5" fill="${G.d}"/>
      <rect x="15" y="12.5" width="6" height="44.5" fill="${G.b}"/>
      <rect x="43" y="12.5" width="6" height="44.5" fill="${G.d}"/>
      <rect x="26" y="26" width="12" height="15" rx="3" fill="${G.b}"/>
      <rect x="32" y="26" width="6" height="15" rx="3" fill="${G.d}"/>
      <circle cx="32" cy="32" r="2.4" fill="${t.dd}"/>
      <rect x="31" y="32" width="2" height="5" fill="${t.dd}"/>
      <path d="M13 22 C14 18 18 15 24 14" stroke="${t.ll}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`);
  },
  penalty: () => {
    const t = tones(TOOL_COLOR.penalty);
    const net = [16, 22, 28, 34, 40, 46].map((x) => `<line x1="${x}" y1="14" x2="${x}" y2="44" stroke="${t.lll}" stroke-width="1" opacity=".7"/>`).join("") +
      [20, 26, 32, 38].map((y) => `<line x1="10" y1="${y}" x2="54" y2="${y}" stroke="${t.lll}" stroke-width="1" opacity=".7"/>`).join("");
    return svg(`
      <rect x="10" y="14" width="44" height="30" fill="${t.d}"/>
      ${net}
      <rect x="7" y="10" width="50" height="5" rx="2" fill="${W}"/>
      <rect x="7" y="10" width="5" height="36" rx="2" fill="${W}"/>
      <rect x="52" y="10" width="5" height="36" rx="2" fill="${t.lll}"/>
      <ellipse cx="32" cy="58" rx="15" ry="3" fill="${t.ddd}" opacity=".45"/>
      <circle cx="32" cy="44" r="13" fill="${W}"/>
      <path d="M32 31 A13 13 0 0 1 45 44 A13 13 0 0 1 32 57Z" fill="${t.lll}"/>
      <path d="M32 38.5 L37 42 L35 48 L29 48 L27 42Z" fill="${"#1C1A2B"}"/>
      <path d="M32 31.5 L32 36 M42.5 38 L38.5 41 M41 52 L37 49.5 M23 52 L27 49.5 M21.5 38 L25.5 41" stroke="${"#1C1A2B"}" stroke-width="2.2" stroke-linecap="round"/>`);
  },
  board: () => {
    const t = tones(TOOL_COLOR.board);
    return svg(`
      <path d="M17 14 C6 14 6 32 21 32" stroke="${G.d}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M47 14 C58 14 58 32 43 32" stroke="${G.dd}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M15 8 H49 V20 C49 31 41 38 32 38 C23 38 15 31 15 20Z" fill="${G.b}"/>
      <path d="M32 8 H49 V20 C49 31 41 38 32 38Z" fill="${G.d}"/>
      <rect x="28" y="37" width="8" height="9" fill="${G.dd}"/>
      <rect x="20" y="45" width="24" height="6" rx="2" fill="${G.b}"/>
      <rect x="16" y="50" width="32" height="9" rx="3" fill="${t.ddd}"/>
      <rect x="32" y="50" width="16" height="9" rx="3" fill="${mix(t.ddd, "#000000", 0.25)}"/>
      <path d="M32 14 L34.2 18.6 L39.2 19.2 L35.5 22.6 L36.5 27.6 L32 25.1 L27.5 27.6 L28.5 22.6 L24.8 19.2 L29.8 18.6Z" fill="${W}"/>
      <rect x="19" y="11" width="4" height="12" rx="2" fill="${G.l}"/>`);
  },
  shop: () => {
    const t = tones(TOOL_COLOR.shop);
    const coin = (x: number, y: number) => `
      <ellipse cx="${x}" cy="${y + 3}" rx="13" ry="5" fill="${G.dd}"/>
      <rect x="${x - 13}" y="${y}" width="26" height="3" fill="${G.dd}"/>
      <ellipse cx="${x}" cy="${y}" rx="13" ry="5" fill="${G.b}"/>
      <ellipse cx="${x}" cy="${y}" rx="8" ry="2.8" fill="${G.d}"/>`;
    return svg(`
      <ellipse cx="32" cy="58" rx="22" ry="3" fill="${t.ddd}" opacity=".4"/>
      ${coin(20, 52)}${coin(20, 46)}${coin(20, 40)}
      ${coin(43, 52)}${coin(43, 46)}${coin(43, 40)}${coin(43, 34)}${coin(43, 28)}
      <circle cx="21" cy="20" r="11" fill="${W}"/>
      <rect x="19" y="13" width="4" height="14" rx="2" fill="${t.b}"/>
      <rect x="14" y="18" width="14" height="4" rx="2" fill="${t.b}"/>`);
  },
  more: () => {
    const t = tones(TOOL_COLOR.more);
    return svg(`
      <rect x="10" y="10" width="19" height="19" rx="6" fill="${W}"/>
      <rect x="35" y="10" width="19" height="19" rx="6" fill="${t.lll}"/>
      <rect x="10" y="35" width="19" height="19" rx="6" fill="${t.lll}"/>
      <rect x="35" y="35" width="19" height="19" rx="6" fill="${W}"/>
      <circle cx="44.5" cy="19.5" r="4" fill="${t.b}"/>
      <circle cx="19.5" cy="44.5" r="4" fill="${t.b}"/>`);
  },
  starChest: () => {
    const t = tones("#7A3FD1");
    return svg(`
      <ellipse cx="32" cy="58" rx="22" ry="3.5" fill="#000" opacity=".18"/>
      <rect x="9" y="30" width="46" height="27" rx="4" fill="${t.b}"/>
      <rect x="32" y="30" width="23" height="27" rx="4" fill="${t.d}"/>
      <path d="M9 30 C9 16 18 11 32 11 C46 11 55 16 55 30Z" fill="${t.l}"/>
      <path d="M32 11 C46 11 55 16 55 30 L32 30Z" fill="${t.b}"/>
      <rect x="9" y="28" width="46" height="5" fill="${G.d}"/>
      <rect x="15" y="12.5" width="5" height="44.5" fill="${G.b}"/>
      <rect x="44" y="12.5" width="5" height="44.5" fill="${G.d}"/>
      <path d="M32 33 L35.3 39.6 L42.5 40.6 L37.2 45.6 L38.6 52.8 L32 49.3 L25.4 52.8 L26.8 45.6 L21.5 40.6 L28.7 39.6Z" fill="${G.b}"/>
      <path d="M32 33 L35.3 39.6 L42.5 40.6 L37.2 45.6 L38.6 52.8 L32 49.3Z" fill="${G.d}"/>
      <path d="M13 22 C14 18 18 15 24 14" stroke="${t.ll}" stroke-width="2.4" stroke-linecap="round" fill="none"/>`);
  },
};

const cache = new Map<RewardArtKey, string>();

/** Ödül simgesinin SVG metni (önbellekli). */
export function rewardArtXml(key: RewardArtKey): string {
  let x = cache.get(key);
  if (!x) {
    x = ART[key]();
    cache.set(key, x);
  }
  return x;
}

/** Karo renkleri (yüz + dudak). Sandık turuncu karoda, yıldız sandığı mor karoda. */
export const REWARD_TILE: Record<RewardArtKey, { face: string; lip: string }> = {
  gift: { face: TOOL_COLOR.gift, lip: mix(TOOL_COLOR.gift, "#000000", 0.25) },
  wheel: { face: TOOL_COLOR.wheel, lip: mix(TOOL_COLOR.wheel, "#000000", 0.25) },
  chest: { face: TOOL_COLOR.chest, lip: mix(TOOL_COLOR.chest, "#000000", 0.25) },
  penalty: { face: TOOL_COLOR.penalty, lip: mix(TOOL_COLOR.penalty, "#000000", 0.25) },
  board: { face: "#14A36B", lip: mix("#14A36B", "#000000", 0.25) },
  shop: { face: TOOL_COLOR.shop, lip: mix(TOOL_COLOR.shop, "#000000", 0.25) },
  more: { face: TOOL_COLOR.more, lip: mix(TOOL_COLOR.more, "#000000", 0.25) },
  starChest: { face: "#A06BFF", lip: "#6A35C9" },
};
