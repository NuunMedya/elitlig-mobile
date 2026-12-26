/**
 * YILBAŞI BİLETİ — destede, bilet listesinde ve hikâye görselinde aynı bilet.
 *
 * Desen numaradan türer (numara % 8): sunucu her desteye sekiz deseni birer kez
 * koyar, üye biletini sonra açtığında da aynı görseli görür.
 *
 * Ölçüler 360 birimlik tasarım genişliğinden (`unitFor`) türer; destedeki küçük
 * bilet ile 1080 px'lik hikâyedeki bilet aynı çizimin iki boyudur. Renkler
 * donmuş koyu paletten gelir: görsel iki temada da aynıdır.
 */

import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { withAlpha } from "@/components/ui";
import { unitFor } from "@/lib/share/canvas";
import { dark as P, fonts } from "@/theme";

const ART = [
  require("../../assets/yilbasi/bilet-1.webp"),
  require("../../assets/yilbasi/bilet-2.webp"),
  require("../../assets/yilbasi/bilet-3.webp"),
  require("../../assets/yilbasi/bilet-4.webp"),
  require("../../assets/yilbasi/bilet-5.webp"),
  require("../../assets/yilbasi/bilet-6.webp"),
  require("../../assets/yilbasi/bilet-7.webp"),
  require("../../assets/yilbasi/bilet-8.webp"),
];

export const TICKET_ASPECT = 1.75;
const STUB = 46;

export const TicketArt = React.memo(function TicketArt({
  number,
  width,
  username,
  selected = false,
  notchColor,
}: {
  number: string;
  width: number;
  /** Verilirse bilet sahiplidir: ad ve çekiliş adı da yazılır. */
  username?: string;
  selected?: boolean;
  /** Koçan çentiklerinin rengi = biletin arkasındaki düz zemin. Zemin düz değilse verilmez. */
  notchColor?: string;
}) {
  const u = unitFor(width);
  const height = width / TICKET_ASPECT;
  const owned = username != null;
  const notch = { width: u(22), height: u(22), borderRadius: u(11), right: u(STUB - 11), backgroundColor: notchColor };

  return (
    <View style={[styles.ticket, { width, height, borderRadius: u(20), borderWidth: Math.max(1, u(selected ? 7 : 2.5)) }, selected ? styles.selected : null]}>
      <Image source={ART[Number(number) % ART.length]} style={styles.art} resizeMode="cover" />

      <View style={[styles.body, { left: u(122), right: u(STUB + 4) }]}>
        {owned ? (
          <Text style={[styles.over, { fontSize: u(12.5), lineHeight: u(17), letterSpacing: u(1.3) }]} numberOfLines={1} allowFontScaling={false}>
            YILBAŞI ÇEKİLİŞİ
          </Text>
        ) : null}
        <Text style={[styles.number, { fontSize: u(owned ? 56 : 60), lineHeight: u(owned ? 64 : 70), letterSpacing: u(-1) }]} numberOfLines={1} allowFontScaling={false}>
          {number}
        </Text>
        {owned ? (
          <Text style={[styles.name, { fontSize: u(15), lineHeight: u(20), marginTop: u(4) }]} numberOfLines={1} allowFontScaling={false}>
            {username}
          </Text>
        ) : null}
      </View>

      <View style={[styles.perforation, { right: u(STUB), borderLeftWidth: Math.max(1, u(2)) }]} />
      {/* Koçan yazısı: bilet boyunda yatay kutu, koçanın ortasında 90° döner. */}
      <View style={[styles.stub, { width: height, height: u(STUB), top: (height - u(STUB)) / 2, right: (u(STUB) - height) / 2 }]}>
        <Text style={[styles.year, { fontSize: u(20), lineHeight: u(26), letterSpacing: u(4) }]} numberOfLines={1} allowFontScaling={false}>
          2027
        </Text>
      </View>
      {notchColor ? (
        <>
          <View style={[styles.notch, notch, { top: u(-13) }]} />
          <View style={[styles.notch, notch, { bottom: u(-13) }]} />
        </>
      ) : null}
    </View>
  );
});

const gold = P.adminAccent;

const styles = StyleSheet.create({
  ticket: { overflow: "hidden", borderColor: withAlpha(gold, 0.55), backgroundColor: P.inkBlock },
  selected: { borderColor: gold },
  art: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  body: { position: "absolute", top: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  over: { fontFamily: fonts.heading, color: gold },
  number: { fontFamily: fonts.bold, color: P.onDark, fontVariant: ["tabular-nums"], includeFontPadding: false },
  name: { fontFamily: fonts.semibold, color: P.onDark },
  perforation: { position: "absolute", top: 0, bottom: 0, borderStyle: "dashed", borderColor: withAlpha(P.onDark, 0.55) },
  stub: { position: "absolute", alignItems: "center", justifyContent: "center", transform: [{ rotate: "90deg" }] },
  year: { fontFamily: fonts.bold, color: gold },
  notch: { position: "absolute" },
});
