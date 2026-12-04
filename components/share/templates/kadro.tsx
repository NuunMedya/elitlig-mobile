/**
 * KADRO ŞABLONU — Kadro kurucu görseli (web: /kadro). Sekiz oyuncu, mevkilerine
 * göre sahaya dizilir (lib/kadro/layout.ts); başlık ve takım amblemi üstte.
 * Paylaşım stüdyosunda (boy, stil, Kaydet/Paylaş) diğer görsellerle aynı yoldan çıkar.
 */

import React from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";

import { kadroCoordinate, positionShort, type KadroEntry } from "@/lib/kadro/layout";
import { Poster } from "../canvas/Layout";
import { CText, Crest, FitName, Kicker, Portrait } from "../canvas/Primitives";
import type { ShareFrame, ShareTemplateDef } from "../canvas/types";

export interface KadroShareData {
  title: string;
  teamName: string | null;
  teamLogo: string | null;
  entries: KadroEntry[];
  league?: string | null;
  footer?: string | null;
}

/** Saha çizgileri 100 × 100 kutuda; kutu kare olduğu için daireler bozulmaz. */
function PitchLines({ f }: { f: ShareFrame }) {
  const stroke = f.t.glassLine;
  const w = Math.max(1, f.u(1.1));
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" style={{ position: "absolute" }}>
      <Rect x="4" y="4" width="92" height="92" fill="none" stroke={stroke} strokeWidth={w / (f.W / 100)} />
      <Line x1="4" y1="30" x2="96" y2="30" stroke={stroke} strokeWidth={w / (f.W / 100)} />
      <Circle cx="50" cy="30" r="11" fill="none" stroke={stroke} strokeWidth={w / (f.W / 100)} />
      <Rect x="20" y="77" width="60" height="19" fill="none" stroke={stroke} strokeWidth={w / (f.W / 100)} />
      <Rect x="36" y="89" width="28" height="7" fill="none" stroke={stroke} strokeWidth={w / (f.W / 100)} />
    </Svg>
  );
}

function Spot({ f, entry, x, y }: { f: ShareFrame; entry: KadroEntry; x: number; y: number }) {
  const { u, t } = f;
  const box = u(76);
  return (
    <View style={{ position: "absolute", left: `${x}%`, top: `${y}%`, width: box, marginLeft: -box / 2, marginTop: -u(24), alignItems: "center" }}>
      <View>
        <Portrait f={f} image={entry.image} name={entry.name} size={f.story ? 44 : 38} ring="sig" />
        <View
          style={{
            position: "absolute",
            right: -u(8),
            top: -u(3),
            paddingHorizontal: u(4),
            paddingVertical: u(1.5),
            borderRadius: u(10),
            backgroundColor: t.hot,
          }}
        >
          <CText f={f} k="micro" color={t.onFill} scale={0.95}>
            {positionShort(entry.position)}
          </CText>
        </View>
      </View>
      <View style={{ marginTop: u(3), paddingHorizontal: u(6), paddingVertical: u(2.5), borderRadius: u(9), backgroundColor: t.glassStrong, maxWidth: u(86) }}>
        <FitName f={f} k="label" text={entry.name} width={74} lines={1} caps scale={0.95} color={t.ink} />
      </View>
    </View>
  );
}

function KadroPoster({ f, d }: { f: ShareFrame; d: KadroShareData }) {
  const { u } = f;
  const filled = d.entries.filter((e) => e.name.trim());
  return (
    <Poster f={f} mood="center" title={d.league || d.teamName} meta="Maç kadrosu" tag="KADRO" footer={d.footer}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: u(10) }}>
        {d.teamLogo ? <Crest f={f} logo={d.teamLogo} name={d.teamName} size={f.story ? 44 : 36} /> : null}
        <View style={{ flex: 1 }}>
          <Kicker f={f}>{`${filled.length}/${d.entries.length} oyuncu`}</Kicker>
          <FitName f={f} k="title" text={d.title} room={16} lines={2} align="left" scale={f.story ? 0.9 : 0.72} style={{ marginTop: u(4) }} />
        </View>
      </View>
      <View style={{ flex: 1, justifyContent: "center" }}>
        <View style={{ width: "100%", aspectRatio: 1, borderRadius: u(14), overflow: "hidden", backgroundColor: f.t.glass }}>
          <PitchLines f={f} />
          {d.entries.map((entry, index) =>
            entry.name.trim() ? <Spot key={entry.slot} f={f} entry={entry} {...kadroCoordinate(d.entries, index)} /> : null
          )}
        </View>
      </View>
    </Poster>
  );
}

export function kadroTemplates(d: KadroShareData): ShareTemplateDef[] {
  return [{ key: "saha", label: "Saha", render: (f) => <KadroPoster f={f} d={d} /> }];
}
