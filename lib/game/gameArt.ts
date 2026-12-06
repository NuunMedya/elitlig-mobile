/**
 * OYUN ÇİZİMLERİ — 2026-12 v9 "ATÖLYE / GECE MAÇI" (veri).
 *
 * Kullanıcı v8'in "tek renk blok + tek beyaz simge" dilini "çok basit"
 * buldu: "sade olmalı ama basit olmamalı, zekice bir şeyler tasarla". v9'da
 * her oyunun kartında, oyunun KENDİ RENGİNİN TONLARIYLA (açık, koyu, beyaz)
 * çizilmiş, mekaniğini anlatan bir sahne var: Elit Üçlü'de ızgarada beyaz
 * üçlü, Kantin'de katmanlı bardaklar, Penaltı'da perspektif kale ve köşeye
 * süzülen top yayı, Slalom'da derinleşen koniler, Kim Bu?'da soru işaretli
 * silüet ve ipucu kartları … Kontur, parlama, gradyan yok; derinlik yalnız
 * ton farkından. Çizimler kartın kenarından taşacak gibi kurgulanmıştır.
 *
 * SVG metni üretir (react-native-svg `SvgXml` çizer): 0 0 160 160 tuval.
 * Renkler veri (oyun rengi + karışımları), bu yüzden lib/ altında.
 */

export interface Tones {
  b: string;
  l: string;
  ll: string;
  lll: string;
  d: string;
  dd: string;
  ddd: string;
  w: string;
}

export interface ArtFonts {
  bold: string;
  black: string;
}

const hx = (h: string) => {
  const s = h.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(s.substr(i, 2), 16));
};

/** İki rengi karıştırır (t: 0 → a, 1 → b). */
export function mix(a: string, b: string, t: number) {
  const A = hx(a);
  const B = hx(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

/** Oyun renginin tonları. */
export function tones(c: string): Tones {
  return { b: c, l: mix(c, "#ffffff", 0.22), ll: mix(c, "#ffffff", 0.45), lll: mix(c, "#ffffff", 0.7), d: mix(c, "#000000", 0.14), dd: mix(c, "#000000", 0.3), ddd: mix(c, "#000000", 0.45), w: "#ffffff" };
}

const ART: Record<string, (t: Tones, F: ArtFonts) => string> = {

 uclu:(t: Tones, F: ArtFonts)=>{let s='';for(let r=0;r<4;r++)for(let c=0;c<4;c++){const x=18+c*36,y=18+r*36;const hit=r==2&&c>=1;s+=`<rect x="${x}" y="${y}" width="30" height="30" rx="9" fill="${hit?t.d:((r+c)%2?t.d:t.l)}" opacity="${hit?1:.9}"/>`;
  if(!hit){const k=(r * 3 + c * 5)%3;s+= k==0?`<circle cx="${x+15}" cy="${y+15}" r="8" fill="${t.ll}"/>`:k==1?`<rect x="${x+8}" y="${y+8}" width="14" height="14" rx="4" fill="${t.dd}"/>`:`<path d="M${x+15} ${y+6} L${x+24} ${y+22} L${x+6} ${y+22}Z" fill="${t.lll}" opacity=".8"/>`;}}
  s+=`<rect x="52" y="90" width="102" height="30" rx="15" fill="${t.dd}"/>`;
  for(let c=1;c<4;c++){const x=18+c*36+15;s+=`<circle cx="${x}" cy="105" r="11" fill="#fff"/><circle cx="${x}" cy="105" r="4.2" fill="${t.b}"/>`;}
  return s+`<path d="M60 74 l4 -9 l4 9 l9 4 l-9 4 l-4 9 l-4 -9 l-9 -4z" fill="#fff"/>`;},
 ucle:(t: Tones, F: ArtFonts)=>`<g transform="translate(0 0)">${([[22,20,t.d],[60,12,t.l],[98,24,t.d],[38,48,t.ll],[78,44,t.dd],[112,58,t.l],[24,80,t.l],[62,76,t.d]] as [number, number, string][]).map(([x,y,c],i)=>`<rect x="${x}" y="${y+5}" width="34" height="40" rx="9" fill="${t.ddd}" opacity=".35"/><rect x="${x}" y="${y}" width="34" height="40" rx="9" fill="${c}"/><circle cx="${x+17}" cy="${y+20}" r="${i%3==0?8:6}" fill="${i%2?'#fff':t.lll}" opacity="${i%2?.9:.7}"/>`).join('')}
 <rect x="8" y="126" width="150" height="30" rx="12" fill="${t.ddd}" opacity=".55"/>
 ${[0,1,2].map(i=>`<rect x="${16+i*38}" y="120" width="32" height="32" rx="8" fill="#fff"/><circle cx="${32+i*38}" cy="136" r="7" fill="${t.b}"/>`).join('')}
 <rect x="130" y="120" width="22" height="32" rx="8" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="4 4" opacity=".7"/></g>`,
 soyunma:(t: Tones, F: ArtFonts)=>`${[0,1,2,3].map(i=>`<rect x="${6+i*40}" y="10" width="36" height="150" rx="6" fill="${i==2?t.ddd:(i%2?t.d:t.l)}"/>${i!=2?[0,1,2].map(k=>`<rect x="${14+i*40}" y="${22+k*7}" width="20" height="3" rx="1.5" fill="${t.ddd}" opacity=".35"/>`).join('')+`<rect x="${34+i*40}" y="76" width="4" height="14" rx="2" fill="${t.dd}"/>`:''}`).join('')}
 <path d="M88 10 L72 18 L72 152 L88 160Z" fill="${t.lll}"/>
 <g transform="translate(92 40)"><path d="M6 4 L12 2 Q17 7 22 2 L28 4 L34 12 L29 17 L27 15 L27 40 L7 40 L7 15 L5 17 L0 12Z" fill="#fff"/><text x="17" y="31" font-family="${F.bold}" font-size="16" fill="${t.b}" text-anchor="middle">10</text></g>
 <rect x="94" y="96" width="32" height="4" rx="2" fill="${t.d}"/>`,
 kantin:(t: Tones, F: ArtFonts)=>`<g transform="translate(18 22) scale(.8)">${([[14,[t.ll,t.d,t.lll,t.dd]],[62,[t.dd,t.lll,t.d,null]],[110,[t.d,t.dd,null,null]]] as [number, (string | null)[]][]).map(([x,ls])=>`<path d="M${x} 30 L${x+40} 30 L${x+36} 150 Q${x+20} 156 ${x+4} 150 Z" fill="${t.ddd}" opacity=".28"/>
 ${ls.map((c,i)=>c?`<path d="M${x+4+i*0} ${150-i*28} L${x+36} ${150-i*28} L${x+37.2-(i+1)*0} ${122-i*28} L${x+2.8} ${122-i*28}Z" fill="${c}"/>`:'').join('')}
 <path d="M${x} 30 L${x+40} 30" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M${x+6} 40 L${x+9} 140" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>`).join('')}
 <path d="M78 6 q14 -2 24 10" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-dasharray="1 7"/><path d="M100 12 l6 6 l-8 2z" fill="#fff"/></g>`,
 kariyer:(t: Tones, F: ArtFonts)=>`${[0,1,2,3,4].map(i=>`<rect x="${-4+i*32}" y="${130-i*26}" width="40" height="${40+i*26}" fill="${[t.l,t.d,t.l,t.d,t.ll][i]}"/><rect x="${-4+i*32}" y="${130-i*26}" width="40" height="6" fill="#fff" opacity=".35"/>`).join('')}
 <path d="M10 120 Q30 112 44 98 T76 72 T108 46 T140 20" stroke="#fff" stroke-width="3" fill="none" stroke-dasharray="2 7" stroke-linecap="round"/>
 <circle cx="76" cy="72" r="9" fill="#fff"/><circle cx="76" cy="72" r="4" fill="${t.b}"/>
 <path d="M138 2 L138 26" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M139 3 L156 8 L139 14Z" fill="#fff"/>`,
 penalti:(t: Tones, F: ArtFonts)=>`<path d="M-10 160 L40 70 L160 70 L170 160Z" fill="${t.d}"/>
 ${[0,1,2,3,4,5,6].map(i=>`<path d="M${40+i*20} 70 L${30+i*24} 160" stroke="${t.dd}" stroke-width="2"/>`).join('')}${[0,1,2,3].map(i=>`<path d="M${40-i*12} ${82+i*24} L170 ${82+i*24}" stroke="${t.dd}" stroke-width="2"/>`).join('')}
 <path d="M36 160 L36 64 L164 64" stroke="#fff" stroke-width="7" fill="none" stroke-linejoin="round"/>
 <circle cx="140" cy="88" r="16" fill="none" stroke="#fff" stroke-width="2.5" stroke-dasharray="3 5"/>
 <path d="M60 150 Q90 40 138 86" stroke="#fff" stroke-width="2.5" fill="none" stroke-dasharray="2 7" stroke-linecap="round"/>
 <circle cx="140" cy="88" r="9" fill="#fff"/><path d="M140 82 l4 3 l-1.5 5 h-5 l-1.5 -5z" fill="${t.b}"/>`,
 gunun:(t: Tones, F: ArtFonts)=>`<g transform="rotate(-8 80 90)"><rect x="34" y="40" width="96" height="112" rx="16" fill="${t.dd}"/></g><g transform="rotate(5 80 90)"><rect x="34" y="34" width="96" height="112" rx="16" fill="${t.l}"/></g>
 <rect x="32" y="26" width="96" height="112" rx="16" fill="#fff"/><rect x="32" y="26" width="96" height="30" rx="16" fill="${t.ll}"/><rect x="32" y="42" width="96" height="14" fill="${t.ll}"/>
 <rect x="54" y="16" width="7" height="20" rx="3.5" fill="${t.ddd}"/><rect x="99" y="16" width="7" height="20" rx="3.5" fill="${t.ddd}"/>
 <text x="80" y="118" font-family="${F.black}" font-size="62" fill="${t.b}" text-anchor="middle">10</text>`,
 slalom:(t: Tones, F: ArtFonts)=>`<path d="M60 0 L100 0 L170 160 L-10 160Z" fill="${t.d}"/><path d="M78 0 L82 0 L90 160 L70 160Z" fill="${t.l}" opacity=".5"/>
 ${[[64,30,.45],[98,58,.65],[52,96,.85],[112,138,1.1]].map(([x,y,s])=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-6 -26 L6 -26 L16 10 L-16 10Z" fill="#fff"/><rect x="-11" y="-12" width="22" height="6" fill="${t.b}"/><rect x="-22" y="10" width="44" height="7" rx="3" fill="#fff"/></g>`).join('')}
 <path d="M84 6 Q120 40 80 70 Q30 100 96 128 Q130 144 120 170" stroke="#fff" stroke-width="2.5" fill="none" stroke-dasharray="2 7" stroke-linecap="round"/>`,

 kadro:(t: Tones, F: ArtFonts)=>`<path d="M-10 160 L60 0 L100 0 L170 160Z" fill="${t.d}"/><path d="M28 160 L72 0 M132 160 L88 0" stroke="${t.l}" stroke-width="3" stroke-dasharray="10 10" opacity=".6"/>
 <rect x="40" y="22" width="80" height="14" rx="7" fill="#fff" opacity=".9"/><text x="80" y="33" font-family="${F.bold}" font-size="12" fill="${t.b}" text-anchor="middle">×3</text>
 ${[[60,78,1],[98,92,1],[78,120,1.15],[50,132,1.2],[110,136,1.2]].map(([x,y,s],i)=>`<g transform="translate(${x} ${y}) scale(${s})"><circle cx="0" cy="-13" r="7" fill="${i<2?t.lll:'#fff'}"/><rect x="-8" y="-5" width="16" height="20" rx="7" fill="${i<2?t.lll:'#fff'}"/></g>`).join('')}
 ${[0,1,2].map(i=>`<path d="M${30+i*8} ${96+i*14} h-20" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".5"/>`).join('')}`,
 savunma:(t: Tones, F: ArtFonts)=>`<rect x="0" y="0" width="160" height="160" fill="${t.d}" opacity=".0"/>
 <path d="M14 30 Q80 -6 146 30" stroke="${t.l}" stroke-width="3" fill="none" stroke-dasharray="3 8"/>
 ${[24,60,96,132].map((x,i)=>`<g transform="translate(${x} 96)"><circle cy="-30" r="10" fill="${i==1?'#fff':t.lll}"/><rect x="-14" y="-18" width="28" height="44" rx="12" fill="${i==1?'#fff':t.lll}"/><rect x="-14" y="20" width="28" height="40" rx="6" fill="${t.dd}"/></g>`).join('')}
 <circle cx="70" cy="40" r="11" fill="#fff"/><path d="M70 34 l4.5 3.2 -1.7 5.3 h-5.6 l-1.7 -5.3z" fill="${t.b}"/>
 <path d="M70 52 Q66 58 66 64" stroke="#fff" stroke-width="2.5" stroke-dasharray="2 5" fill="none"/><path d="M18 60 l8 -8 M30 52 l-4 0" stroke="#fff" stroke-width="0" />
 <path d="M92 34 l10 -6 M92 44 l12 0 M90 54 l10 6" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
 sektir:(t: Tones, F: ArtFonts)=>`${[[10,124,60],[96,124,64],[52,84,56],[18,44,40],[110,52,40]].map(([x,y,w],i)=>`<rect x="${x}" y="${y+5}" width="${w}" height="14" rx="7" fill="${t.ddd}" opacity=".35"/><rect x="${x}" y="${y}" width="${w}" height="14" rx="7" fill="${i%2?t.l:t.d}"/>`).join('')}
 <path d="M80 150 Q78 110 80 70 Q82 40 84 22" stroke="#fff" stroke-width="2.5" fill="none" stroke-dasharray="2 7" stroke-linecap="round"/>
 <circle cx="84" cy="22" r="14" fill="#fff"/><path d="M84 14 l6.5 4.6 -2.4 7.6 h-8.2 l-2.4 -7.6z" fill="${t.b}"/>
 <text x="132" y="30" font-family="${F.bold}" font-size="20" fill="#fff" text-anchor="middle">×12</text>`,
 eliteleague:(t: Tones, F: ArtFonts)=>`${[0,1,2,3,4].map(i=>`<rect x="6" y="${14+i*28}" width="148" height="22" rx="7" fill="${i==1?t.lll:(i%2?t.l:t.d)}" opacity="${i==1?.9:1}"/><text x="18" y="${30+i*28}" font-family="${F.bold}" font-size="13" fill="${i==1?t.b:t.lll}">${i+1}</text><rect x="34" y="${22+i*28}" width="${60-i*6}" height="6" rx="3" fill="${i==1?t.b:t.lll}" opacity=".7"/>`).join('')}
 <g transform="translate(108 62)"><path d="M0 0 L40 0 L40 16 Q40 38 20 42 Q0 38 0 16Z" fill="#fff"/><path d="M0 6 Q-12 6 -10 18 Q-8 28 3 29 M40 6 Q52 6 50 18 Q48 28 37 29" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="16" y="41" width="8" height="12" fill="#fff"/><rect x="5" y="52" width="30" height="12" rx="3" fill="#fff"/><path d="M20 10 l3 6 6 .8 -4.5 4.2 1.1 6 -5.6 -3 -5.6 3 1.1 -6 -4.5 -4.2 6 -.8z" fill="${t.b}"/></g>`,
 kimbu:(t: Tones, F: ArtFonts)=>`<circle cx="80" cy="66" r="34" fill="${t.dd}"/><path d="M20 170 Q20 112 80 108 Q140 112 140 170Z" fill="${t.dd}"/>
 <rect x="58" y="100" width="44" height="20" fill="${t.dd}"/>
 <text x="80" y="88" font-family="${F.black}" font-size="58" fill="#fff" text-anchor="middle">?</text>
 <g transform="rotate(-10 26 40)"><rect x="4" y="22" width="44" height="30" rx="7" fill="${t.lll}"/><rect x="12" y="31" width="28" height="4" rx="2" fill="${t.b}"/><rect x="12" y="40" width="18" height="4" rx="2" fill="${t.b}" opacity=".6"/></g>
 <g transform="rotate(9 134 120)"><rect x="112" y="104" width="44" height="30" rx="7" fill="#fff"/><text x="134" y="125" font-family="${F.bold}" font-size="15" fill="${t.b}" text-anchor="middle">#10</text></g>`,
 seri:(t: Tones, F: ArtFonts)=>`<path d="M0 0 L96 0 L64 160 L0 160Z" fill="${t.d}"/>
 <g transform="translate(40 70)"><circle cy="-14" r="16" fill="${t.lll}"/><path d="M-30 50 Q-30 6 0 6 Q30 6 30 50Z" fill="${t.lll}"/></g>
 <g transform="translate(122 92)"><circle cy="-14" r="16" fill="#fff"/><path d="M-30 50 Q-30 6 0 6 Q30 6 30 50Z" fill="#fff"/></g>
 <path d="M88 16 L72 58 L86 58 L74 96 L102 48 L88 48 L98 16Z" fill="#fff" stroke="${t.b}" stroke-width="3" stroke-linejoin="round"/>
 <text x="40" y="146" font-family="${F.bold}" font-size="22" fill="#fff" text-anchor="middle">212</text><text x="122" y="152" font-family="${F.bold}" font-size="22" fill="${t.ddd}" text-anchor="middle">198</text>`,
 tahmin:(t: Tones, F: ArtFonts)=>`${([['1',-14,30,t.l,t.lll],['X',0,80,'#fff',t.b],['2',14,130,t.d,t.lll]] as [string, number, number, string, string][]).map(([s,r,x,bg,ink])=>`<g transform="rotate(${r} ${x} 110)"><rect x="${x-26}" y="${s=='X'?36:48}" width="52" height="76" rx="12" fill="${t.ddd}" opacity=".3" transform="translate(0 5)"/><rect x="${x-26}" y="${s=='X'?36:48}" width="52" height="76" rx="12" fill="${bg}"/><text x="${x}" y="${s=='X'?92:104}" font-family="${F.black}" font-size="44" fill="${ink}" text-anchor="middle">${s}</text></g>`).join('')}
 <circle cx="104" cy="40" r="12" fill="${t.dd}"/><path d="M98 40 l4 4 8 -8" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
 fantezi:(t: Tones, F: ArtFonts)=>`<g transform="rotate(-12 60 90)"><rect x="18" y="30" width="78" height="110" rx="14" fill="${t.dd}"/></g>
 <g transform="rotate(6 100 90)"><rect x="56" y="22" width="84" height="120" rx="14" fill="#fff"/>
 <circle cx="98" cy="62" r="18" fill="${t.ll}"/><path d="M74 104 Q74 82 98 82 Q122 82 122 104Z" fill="${t.ll}"/>
 <text x="70" y="44" font-family="${F.black}" font-size="20" fill="${t.b}">88</text>
 ${[0,1,2].map(i=>`<rect x="70" y="${110+i*9}" width="56" height="5" rx="2.5" fill="${t.lll}"/><rect x="70" y="${110+i*9}" width="${[46,30,40][i]}" height="5" rx="2.5" fill="${t.b}"/>`).join('')}</g>`,
 tahminLigi:(t: Tones, F: ArtFonts)=>`<rect x="10" y="34" width="140" height="92" rx="18" fill="${t.dd}"/>
 ${([[24,'2'],[96,'1']] as [number, string][]).map(([x,n])=>`<rect x="${x}" y="48" width="40" height="64" rx="9" fill="#fff"/><path d="M${x} 80 h40" stroke="${t.lll}" stroke-width="2"/><text x="${x+20}" y="100" font-family="${F.black}" font-size="48" fill="${t.b}" text-anchor="middle">${n}</text>`).join('')}
 <circle cx="80" cy="70" r="4.5" fill="#fff"/><circle cx="80" cy="90" r="4.5" fill="#fff"/>
 <rect x="36" y="18" width="88" height="10" rx="5" fill="${t.l}"/><rect x="58" y="134" width="44" height="10" rx="5" fill="${t.l}"/>`,
 finalTahmin:(t: Tones, F: ArtFonts)=>`<g transform="rotate(-6 80 80)"><path d="M18 24 L142 24 L142 62 Q130 62 130 74 Q130 86 142 86 L142 136 L18 136 L18 86 Q30 86 30 74 Q30 62 18 62Z" fill="#fff"/>
 <path d="M44 74 h72" stroke="${t.ll}" stroke-width="2" stroke-dasharray="4 4"/>
 ${[0,1].map(i=>`<circle cx="44" cy="${42+i*14}" r="5" fill="${t.b}"/><path d="M41.5 ${42+i*14} l2 2 3.5 -3.5" stroke="#fff" stroke-width="1.8" fill="none"/><rect x="56" y="${39+i*14}" width="${60-i*16}" height="6" rx="3" fill="${t.ll}"/>`).join('')}
 ${[0,1].map(i=>`<circle cx="44" cy="${94+i*16}" r="5" fill="${t.lll}"/><rect x="56" y="${91+i*16}" width="${50-i*10}" height="6" rx="3" fill="${t.lll}"/>`).join('')}
 <text x="118" y="122" font-family="${F.black}" font-size="22" fill="${t.b}" text-anchor="middle">×4</text></g>`,
 kulupArenasi:(t: Tones, F: ArtFonts)=>`<path d="M-10 70 Q80 20 170 70 L170 160 L-10 160Z" fill="${t.dd}"/><path d="M-10 96 Q80 56 170 96 L170 160 L-10 160Z" fill="${t.d}"/><path d="M-10 122 Q80 92 170 122 L170 160 L-10 160Z" fill="${t.l}"/>
 ${[0,1,2,3,4,5,6,7,8].map(i=>`<circle cx="${8+i*18}" cy="${78-Math.sin(i/8*Math.PI)*22}" r="3" fill="${t.lll}" opacity=".7"/>`).join('')}
 <rect x="46" y="112" width="22" height="48" rx="3" fill="${t.lll}"/><rect x="69" y="96" width="22" height="64" rx="3" fill="#fff"/><rect x="92" y="122" width="22" height="38" rx="3" fill="${t.lll}"/>
 <path d="M71 86 L74 78 L80 84 L86 78 L89 86Z" fill="#fff"/><text x="80" y="116" font-family="${F.black}" font-size="16" fill="${t.b}" text-anchor="middle">1</text>`,

};

/** Oyunun çizimi (SVG metni). Bilinmeyen oyun → Penaltı. */
export function gameArtXml(game: string, color: string, fonts: ArtFonts) {
  const draw = ART[game] ?? ART.penalti;
  return `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg">${draw(tones(color), fonts)}</svg>`;
}

export const ART_GAMES = Object.keys(ART);
