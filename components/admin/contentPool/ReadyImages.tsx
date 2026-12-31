/**
 * HAZIR GÖRSELLER — üretilmiş dosyaların paylaşım ekranı (toplu üretim ve
 * stüdyodan gelen görseller): önizleme şeridi, düzenlenebilir metin, paylaşım.
 *
 * ÇOKLU PAYLAŞIM: cihazın paylaşım menüsü tek dosya alır (expo-sharing). Bu
 * yüzden birden çok görselde menü sırayla açılır; ya da hepsi tek seferde
 * seçilen klasöre kaydedilir (iOS Dosyalar, Android klasör).
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import * as Clipboard from "expo-clipboard";
import { Directory, File } from "expo-file-system";
import React, { useState } from "react";
import { Image, Platform, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button, Input, Touchable, useToast } from "@/components/ui";
import { ShareTurn } from "@/components/share/ShareTurn";
import { nextTurn, shareQueue, type Turn } from "@/lib/admin/contentPool/turns";
import { shareImageFile } from "@/lib/share/capture";
import { colors, hairline, radius, space, textScale, type } from "@/theme";

export interface ReadyImage {
  key: string;
  uri: string;
  /** Uzantısız dosya adı. */
  name: string;
  ext?: "png" | "jpg";
  label: string;
  /** En / boy. */
  ratio: number;
  sharedKey?: string;
}

const THUMB_H = 200;

export function ReadyImages({ images, text, onText, onShared, footer }: { images: ReadyImage[]; text: string; onText: (value: string) => void; onShared?: (image: ReadyImage) => void; footer?: React.ReactNode }) {
  const toast = useToast();
  const [busy, setBusy] = useState<"share" | "folder" | null>(null);
  /** Menüsü az önce kapanan görsel ve sırası. */
  const [turn, setTurn] = useState<(Turn & { list: ReadyImage[] }) | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const many = images.length > 1;

  const markDone = (image: ReadyImage) => {
    setDone((prev) => new Set(prev).add(image.key));
    onShared?.(image);
  };
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(text);
      toast.show({ message: "Metin kopyalandı.", tone: "success" });
    } catch {
      toast.show({ message: "Metin kopyalanamadı.", tone: "danger" });
    }
  };
  const open = async (list: ReadyImage[], at: Turn) => {
    if (busy) return;
    setBusy("share");
    try {
      if (text) await Clipboard.setStringAsync(text).catch(() => false);
      const image = list[at.index];
      if ((await shareImageFile(image.uri, image.name, image.ext)) === "unavailable") throw new Error("unavailable");
      setTurn({ ...at, list });
    } catch {
      setTurn(null);
      toast.show({ message: "Paylaşım menüsü açılamadı. Klasöre kaydetmeyi dene.", tone: "danger" });
    } finally {
      setBusy(null);
    }
  };
  const saveAll = async () => {
    if (busy) return;
    setBusy("folder");
    let saved = 0;
    try {
      const folder = await Directory.pickDirectoryAsync();
      for (const image of images) {
        const ext = image.ext ?? "png";
        const target = folder.createFile(`${image.name}.${ext}`, ext === "png" ? "image/png" : "image/jpeg");
        target.write(await new File(image.uri).bytes());
        saved += 1;
      }
      toast.show({ message: `${saved} görsel klasöre kaydedildi.`, tone: "success" });
    } catch (error) {
      // Klasör seçiminden vazgeçmek hata değildir.
      const cancelled = saved === 0 && /cancel/i.test(String((error as Error)?.message ?? ""));
      if (!cancelled) toast.show({ message: saved ? `${saved} görsel kaydedildi, kalanı kaydedilemedi.` : "Klasöre kaydedilemedi.", tone: "danger" });
    } finally {
      setBusy(null);
    }
  };

  const left = images.filter((image) => !done.has(image.key));
  const queue = shareQueue(images, done);
  return (
    <View style={styles.root}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail} style={styles.railBox}>
        {images.map((image) => {
          const shared = done.has(image.key);
          return (
            <Touchable key={image.key} feedback="card" onPress={() => void open([image], { index: 0, total: 1 })} disabled={busy != null} style={styles.cell} accessibilityRole="button" accessibilityLabel={`${image.label}${shared ? ", paylaşıldı" : ""}. Paylaş`}>
              <Image source={{ uri: image.uri }} style={[styles.thumb, { width: Math.round(THUMB_H * Math.min(image.ratio, 1.5)) }]} resizeMode="contain" />
              <View style={styles.cellFoot}>
                <Ionicons name={shared ? "checkmark-circle" : "share-outline"} size={16} color={shared ? colors.win : colors.textTertiary} />
                <Text style={styles.cellText} numberOfLines={1} {...textScale.dense}>
                  {image.label}
                </Text>
              </View>
            </Touchable>
          );
        })}
      </ScrollView>
      <Input label="Gönderi metni" value={text} onChangeText={onText} multiline numberOfLines={7} placeholder="Gönderinin açıklaması" />
      <Button label="Metni kopyala" icon="copy-outline" variant="secondary" size="sm" fullWidth disabled={!text.trim()} onPress={() => void copy()} />
      {turn ? (
        <ShareTurn
          label={turn.list[turn.index].label}
          index={turn.index}
          total={turn.total}
          onMark={() => markDone(turn.list[turn.index])}
          onNext={() => {
            const next = nextTurn(turn);
            if (next) void open(turn.list, next);
          }}
          onFinish={() => setTurn(null)}
        />
      ) : (
        <Button
          label={many ? (left.length && left.length < images.length ? `Kalan ${left.length} görseli paylaş` : `${images.length} görseli sırayla paylaş`) : "Kaydet / Paylaş"}
          icon="share-outline"
          size="lg"
          fullWidth
          loading={busy === "share"}
          disabled={busy != null}
          onPress={() => void open(queue, { index: 0, total: queue.length })}
        />
      )}
      {many && Platform.OS !== "web" ? <Button label="Hepsini klasöre kaydet" icon="folder-outline" variant="secondary" fullWidth loading={busy === "folder"} disabled={busy != null} onPress={() => void saveAll()} /> : null}
      <Text style={styles.hint} {...textScale.dense}>
        {many ? "Menü kapanınca sıradaki görsele sen geçersin. Metin her paylaşımda panoya kopyalanır." : "Paylaşırken metin de panoya kopyalanır; gönderiye yapıştırabilirsin."}
      </Text>
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  railBox: { marginHorizontal: -space.lg },
  rail: { gap: space.md, paddingHorizontal: space.lg },
  cell: { gap: space.xs },
  thumb: { height: THUMB_H, borderRadius: radius.md, borderWidth: hairline, borderColor: colors.border, backgroundColor: colors.surface2 },
  cellFoot: { flexDirection: "row", alignItems: "center", gap: space.xs, maxWidth: 200 },
  cellText: { ...type.caption, color: colors.textSecondary, flexShrink: 1 },
  hint: { ...type.caption, color: colors.textTertiary, textAlign: "center" },
});
