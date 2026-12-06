/**
 * SOHBET KOPYASI — kaynağı `components/ui/Refresh.tsx`.
 *
 * Mesajlar bölümü WhatsApp renk sistemini kullanır; ortak bileşen ise rengini
 * tema paletinden (mor) alır ve API'si değiştirilemez. Bu dosya kaynağın
 * BİREBİR kopyasıdır; tek fark `colors` / `elevate`in `@/lib/chatPalette`ten
 * gelmesidir. Kaynakta davranış değişirse buraya da taşınmalıdır.
 */

/**
 * Refresh — projedeki TÜM listelerin ortak "aşağı çekip yenile" yapılandırması (§5.7).
 *
 * NEDEN ORTAK DOSYA: `RefreshControl` renkleri prop olarak verilir; her ekranda
 * elle yazıldığında biri `tintColor` (iOS), diğeri `colors` (Android) unutur ve
 * spinner platformun varsayılan mavisinde kalır. Burada tek yapılandırma var:
 * marka moru, Android'de `surface2` üstünde.
 *
 * MİNİMUM GÖRÜNÜRLÜK: önbellek sıcakken `refetch` 80ms'de döner ve spinner
 * kırpışır — kullanıcı "yenilendi mi?" diye tereddüt eder. `useMinimumVisible`
 * göstergeyi en az 450ms ekranda tutar; iş bitmiş olsa bile kullanıcı gördüğü
 * hareketle ikna olur.
 *
 * HAPTİK: yenilemeyi kullanıcı BAŞLATTIĞI için `select()` çalar; BAŞARILI
 * bitişte titreşim YOKTUR (sessiz başarı). Hata olursa liste yerinde kalır ve
 * üstte `ErrorState variant="banner"` gösterilir — bu kararı ekran verir.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshControl, type RefreshControlProps } from "react-native";
import { haptics } from "@/theme";
import { colors } from "@/lib/chatPalette";

/** Tek doğru renk yapılandırması — iOS `tintColor`, Android `colors` ister. */
export const refreshTheme = {
  tintColor: colors.brandAccent,
  colors: [colors.brandAccent],
  progressBackgroundColor: colors.surface2,
  progressViewOffset: 0,
} as const;

/** Varsayılan en kısa görünürlük süresi (ms). */
const MIN_VISIBLE_MS = 450;

/**
 * Bir bayrağı en az `ms` boyunca açık tutar.
 * Hızlı dönen isteklerde göstergenin tek karelik yanıp sönmesini engeller.
 */
export function useMinimumVisible(active: boolean, ms: number = MIN_VISIBLE_MS): boolean {
  const [visible, setVisible] = useState(active);
  const startedAt = useRef(0);

  useEffect(() => {
    if (active) {
      startedAt.current = Date.now();
      setVisible(true);
      return undefined;
    }
    if (!visible) return undefined;

    const remaining = Math.max(0, ms - (Date.now() - startedAt.current));
    if (remaining === 0) {
      setVisible(false);
      return undefined;
    }
    const timer = setTimeout(() => setVisible(false), remaining);
    return () => clearTimeout(timer);
  }, [active, ms, visible]);

  return visible;
}

export interface UseRefreshOptions {
  /**
   * Dışarıdan yönetilen yenileme durumu (`query.isRefetching`). Gösterge
   * yalnız kullanıcı aşağı çektiğinde açılır ve bu bayrak (ya da `onRefresh`
   * sözü) bitene dek açık kalır; arka plan yenilemeleri göstergeyi açmaz.
   */
  refreshing?: boolean;
  /** En kısa görünürlük — varsayılan 450ms. */
  minVisible?: number;
  /** Kullanıcı yenilemeyi başlattığında hafif seçim titreşimi (varsayılan açık). */
  haptic?: boolean;
  progressViewOffset?: number;
}

/**
 * Liste ekranlarının tek satırlık yenileme bağlantısı:
 *
 *   const refresh = useRefresh(query.refetch, { refreshing: query.isRefetching });
 *   <FlatList refreshControl={refresh.control} … />
 */
export function useRefresh(
  onRefresh: () => unknown,
  options: UseRefreshOptions = {},
): {
  refreshing: boolean;
  onRefresh: () => void;
  control: React.ReactElement<RefreshControlProps>;
} {
  const { refreshing: controlled, minVisible = MIN_VISIBLE_MS, haptic = true, progressViewOffset = 0 } = options;

  /* SESSİZ ARKA PLAN YENİLEMESİ: gösterge YALNIZ kullanıcı aşağı çektiğinde
     döner. Önceden `refreshing` doğrudan `query.isRefetching`e bağlıydı;
     otomatik yoklama (refetchInterval, odağa dönüş) her çalıştığında spinner
     belirip iOS'ta listeyi aşağı itiyordu — sayfa kendi kendine "zıplıyordu".
     Artık arka plan yenilemesi veriyi sessizce günceller. */
  const [pulled, setPulled] = useState(false);
  const [pending, setPending] = useState(false);
  const sawActive = useRef(false);

  useEffect(() => {
    if (!pulled) return undefined;
    if (controlled) {
      sawActive.current = true;
      return undefined;
    }
    if (pending) return undefined;
    if (controlled === undefined || sawActive.current) {
      setPulled(false);
      return undefined;
    }
    // Dış durum hiç "yenileniyor"a geçmediyse (önbellek tazeydi, sorgu kapalı)
    // gösterge kısa bir süre sonra kendini kapatır.
    const timer = setTimeout(() => setPulled(false), 800);
    return () => clearTimeout(timer);
  }, [pulled, controlled, pending]);

  const busy = useMinimumVisible(pulled, minVisible);

  const handleRefresh = useCallback(() => {
    if (haptic) haptics.select();
    sawActive.current = false;
    setPulled(true);
    setPending(true);
    void Promise.resolve(onRefresh())
      .catch(() => {
        // Hata gösterimi ekranın işi (ErrorState banner); burada yutulur.
      })
      .finally(() => setPending(false));
  }, [haptic, onRefresh]);

  /**
   * DİKKAT — burada SARMALAYICI bileşen (`<Refresh />`) DEĞİL, doğrudan
   * `RefreshControl` üretilir. React Native, Android'de `refreshControl`
   * düğümünü `cloneElement(node, { style }, <içerik>)` ile kopyalar; araya bir
   * sarmalayıcı girerse `style` ve `children` o sarmalayıcıya gider,
   * `RefreshControl` çocuksuz kalır ve AndroidSwipeRefreshLayout "tek çocuk
   * bekliyorum" diye çalışma anında düşer. Ayrıca düğümün tipi böylece
   * `ReactElement<RefreshControlProps>` olur ve liste bileşenlerinin
   * `refreshControl` prop'una dönüşüm (cast) olmadan verilebilir.
   */
  const control = useMemo(
    () => (
      <RefreshControl
        {...refreshControlProps(busy, handleRefresh)}
        progressViewOffset={progressViewOffset}
      />
    ),
    [busy, handleRefresh, progressViewOffset],
  );

  return { refreshing: busy, onRefresh: handleRefresh, control };
}

/** Doğrudan `RefreshControl` yazmak isteyen ekranlar için hazır prop demeti. */
export function refreshControlProps(
  refreshing: boolean,
  onRefresh: () => void,
): Pick<
  RefreshControlProps,
  "refreshing" | "onRefresh" | "tintColor" | "colors" | "progressBackgroundColor"
> {
  return {
    refreshing,
    onRefresh,
    tintColor: refreshTheme.tintColor,
    colors: [...refreshTheme.colors],
    progressBackgroundColor: refreshTheme.progressBackgroundColor,
  };
}
