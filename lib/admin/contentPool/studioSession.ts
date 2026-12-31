/**
 * STÜDYO OTURUMU — uygulama içi stüdyo açıkken kullanılan kısa ömürlü web
 * jetonu. Stüdyo ekranı boyunca tek oturum açılır (sayfa yenilenince yenisi
 * istenmez), sayfa jetonu reddederse yenilenir, ekran kapanınca sunucuda
 * sonlandırılır. Jeton yalnız bellekte durur.
 */
export interface StudioSession {
  token: () => Promise<string>;
  /** Sayfa jetonu reddetti: sıradaki istek yeni oturum açar. */
  renew: () => void;
  end: () => void;
}

export function createStudioSession(open: () => Promise<string>, close: (token: string) => Promise<unknown>): StudioSession {
  let current: Promise<string> | null = null;
  const drop = () => {
    const old = current;
    current = null;
    // Açılmakta olan oturum da gelince kapatılır.
    if (old) void old.then(close).catch(() => undefined);
  };
  return {
    token: () => {
      if (!current) {
        const next = open();
        current = next;
        next.catch(() => {
          if (current === next) current = null;
        });
      }
      return current;
    },
    renew: drop,
    end: drop,
  };
}
