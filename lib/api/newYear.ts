import { get, post } from "../http";

/** Yılbaşı Çekilişi — sunucu: routes/newYear.js, docs/yilbasi-cekilisi.md. */
export interface InstagramAccount {
  handle: string;
  url: string;
}

export interface NewYearTicket {
  id: number;
  /** Beş haneli numara. */
  number: string;
  username: string;
  cityName: string | null;
  mainAccount: InstagramAccount;
  /** İlin hesabı bilinmiyorsa null: yalnız ana hesap istenir. */
  cityAccount: InstagramAccount | null;
  followedMain: boolean;
  followedCity: boolean;
  shared: boolean;
  /** Bütün adımlar tamam: bilet çekilişe dahil. */
  qualified: boolean;
  createdAt: string;
}

export interface NewYearState {
  year: number;
  open: boolean;
  endsAt: string;
  serverNow: string;
  /** Yeni bilet alınabilecek an; şimdi alınabiliyorsa null. */
  nextTicketAt: string | null;
  /** Bekleme yılbaşından sonra bitiyor: yeni bilet hakkı kalmadı. */
  lastTicket: boolean;
  /** En yeni bilet başta. */
  tickets: NewYearTicket[];
}

/** Kampanya bu ziyaretçiye açık mı? Kitleyi sunucu belirler (yalnız yönetim / herkes). */
export const getNewYearAccess = () => get<{ visible: boolean }>("/api/new-year/access");
export const getNewYear = () => get<NewYearState>("/api/new-year");
export const getNewYearDeck = () => get<{ numbers: string[] }>("/api/new-year/deck");
export const claimNewYearTicket = (number: string) => post<NewYearState>("/api/new-year/tickets", { number });
export const confirmNewYearFollow = (handle: string) => post<NewYearState>("/api/new-year/follows", { handle });
export const confirmNewYearShare = (ticketId: number) => post<NewYearState>(`/api/new-year/tickets/${ticketId}/shared`);
