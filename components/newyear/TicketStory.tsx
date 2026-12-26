/**
 * BİLET HİKÂYESİ — Instagram hikâyesi ölçüsünde (1080 × 1920) paylaşım görseli.
 * Etiketlenecek hesaplar görselde de yazar; Instagram etiketi ayrıca ister.
 */

import React from "react";
import { Image, StyleSheet, Text, View } from "react-native";

import { withAlpha } from "@/components/ui";
import type { NewYearTicket } from "@/lib/api/newYear";
import { SAFE, font, unitFor } from "@/lib/share/canvas";
import { dark as P, fonts } from "@/theme";
import { TicketArt } from "./TicketArt";

const BACKGROUND = require("../../assets/yilbasi/hikaye.webp");
const LOGO = require("../../assets/images/elitlig-beyaz.png");

export function TicketStory({ ticket, width }: { ticket: NewYearTicket; width: number }) {
  const u = unitFor(width);
  const handles = [ticket.mainAccount, ticket.cityAccount].filter((account) => account != null);
  return (
    <View style={{ width, height: (width * 16) / 9, backgroundColor: P.bg }}>
      <Image source={BACKGROUND} style={[StyleSheet.absoluteFill, styles.fill]} resizeMode="cover" />

      <View style={[styles.top, { top: u(SAFE.story.top + 10) }]}>
        <Image source={LOGO} style={{ width: u(84), height: u(84), marginVertical: u(-12) }} resizeMode="contain" />
        <Text style={[font(u, "title", 1.12), styles.title, { marginTop: u(10) }]} allowFontScaling={false}>
          {"YILBAŞI\nBİLETİM HAZIR"}
        </Text>
      </View>

      <View style={[styles.ticket, { top: u(212) }]}>
        <TicketArt number={ticket.number} username={ticket.username} width={u(324)} />
      </View>

      <View style={[styles.bottom, { top: u(424), gap: u(7) }]}>
        <Text style={[font(u, "name", 1), styles.cta]} allowFontScaling={false}>
          Sen de biletini Elitlig uygulamasından al
        </Text>
        {handles.map((account) => (
          <View key={account.handle} style={[styles.handle, { borderRadius: u(20), paddingHorizontal: u(16), paddingVertical: u(4) }]}>
            <Text style={[font(u, "name", 1), styles.handleText, { lineHeight: u(22) }]} numberOfLines={1} allowFontScaling={false}>
              @{account.handle}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { width: "100%", height: "100%" },
  top: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  title: { color: P.onDark, textAlign: "center" },
  ticket: { position: "absolute", left: 0, right: 0, alignItems: "center", transform: [{ rotate: "-4deg" }] },
  bottom: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  cta: { color: P.onDark, textAlign: "center", fontFamily: fonts.semibold },
  handle: { backgroundColor: withAlpha(P.gradientInk[1], 0.86) },
  handleText: { color: P.adminAccent },
});
