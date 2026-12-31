/** Uygulama içi stüdyonun web oturumu: aç ve kapat. */
import { API_BASE_URL } from "@/lib/config";
import { post } from "@/lib/http";

export async function openStudioSession(): Promise<string> {
  const { token } = await post<{ token?: string }>("/api/users/session/web");
  if (!token) throw new Error("Oturum açılamadı.");
  return token;
}

/**
 * Yalnız stüdyonun web oturumunu kapatır. Sunucu çıkışta önce çereze bakar:
 * `credentials: "omit"` olmazsa telefonun kendi oturum çerezi gider ve
 * uygulamadaki oturum kapanırdı. Bu yüzden ortak http katmanı kullanılmaz.
 */
export async function closeStudioSession(token: string): Promise<void> {
  await fetch(`${API_BASE_URL}/api/users/logout`, { method: "POST", credentials: "omit", headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ embedded: true }) });
}
