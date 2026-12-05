/**
 * Rehber → tek kişi modeli. Üye (rehber dizini) ile kişisel kart (Kişilerim)
 * farklı biçimlerde gelir; liste satırı, seçim, toplu işlem ve günlük aynı
 * `Person` ile çalışır.
 */

import { memberTeam, type DirectoryMember, type DirectoryTeam, type PersonalContact, type PersonCard } from "@/lib/api/admin/contacts";

import type { LogWho } from "./callLog";

export interface Person {
  /** Seçim ve liste anahtarı: `m5` üye, `c7` manuel kişi. */
  id: string;
  /** Günlük anahtarı: üye hesabı `u5`, manuel `c7`. */
  logKey: string;
  source: "member" | "contact";
  name: string;
  sub: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  /** Uygulama içi mesaj için hesap kimliği. */
  userId: number | null;
  staff: boolean;
  favorite: boolean;
  tags: string[];
  note: string | null;
  team: { name: string; captain: boolean } | null;
  isNew: boolean;
  status: string | null;
  categories: string[];
  route: string;
  createdAt: string | null;
  contact: PersonalContact | null;
  member: DirectoryMember | null;
}

export const memberRoute = (id: number) => `/yonetim/araclar/rehber/uye/${id}`;
export const contactRoute = (id: number) => `/yonetim/araclar/rehber/kisi/${id}`;
export const teamRoute = (id: number) => `/yonetim/araclar/rehber/takim/${id}`;

export function contactToPerson(c: PersonalContact): Person {
  const linked = Boolean(c.member_user_id);
  const phone = c.phones?.[0]?.value || c.phone || null;
  const email = c.emails?.[0]?.value || c.email || null;
  return {
    id: `c${c.id}`,
    logKey: linked ? `u${c.member_user_id}` : `c${c.id}`,
    source: "contact",
    name: c.name,
    sub: linked ? "Üyeye eklenmiş kişisel not" : [c.title, c.company].filter(Boolean).join(" · ") || phone || email || "",
    phone,
    email,
    city: c.city,
    userId: linked ? Number(c.member_user_id) : null,
    staff: false,
    favorite: c.favorite,
    tags: c.tags || [],
    note: c.note,
    team: null,
    isNew: false,
    status: null,
    categories: [linked ? "uye" : "manual"],
    route: linked ? memberRoute(Number(c.member_user_id)) : contactRoute(c.id),
    createdAt: c.createdAt,
    contact: c,
    member: null,
  };
}

export function memberToPerson(m: DirectoryMember, card?: PersonalContact | null): Person {
  return {
    id: `m${m.id}`,
    logKey: `u${m.id}`,
    source: "member",
    name: m.name,
    sub: [`@${m.username}`, m.city].filter(Boolean).join(" · "),
    phone: m.phone,
    email: m.email,
    city: m.city,
    userId: m.id,
    staff: m.categories.includes("yonetim"),
    favorite: Boolean(card?.favorite),
    tags: card?.tags || [],
    note: card?.note ?? null,
    team: memberTeam(m),
    isNew: m.isNew,
    status: m.status,
    categories: m.categories,
    route: memberRoute(m.id),
    createdAt: m.createdAt,
    contact: card ?? null,
    member: m,
  };
}

/** Takım kartındaki kişi (başkan ya da hesaplı oyuncu). */
export function cardToWho(p: PersonCard, team?: string | null): LogWho {
  return { key: `u${p.id}`, name: p.name, sub: team ?? null, phone: p.phone, route: memberRoute(p.id) };
}

export const whoOf = (p: Person): LogWho => ({ key: p.logKey, name: p.name, sub: p.team?.name || p.sub || null, phone: p.phone, route: p.route });

/** Takım kartı için günlük kimliği: iletişim takım adına yazılır, kişi başkandır. */
export function teamWho(t: { team_id: number; team_name: string }, lead?: PersonCard | null): LogWho {
  return { key: `t${t.team_id}`, name: t.team_name, sub: lead ? `${lead.name} · Başkan` : null, phone: lead?.phone ?? null, route: teamRoute(t.team_id) };
}

/** Takımı seçime / toplu işleme sokmak için ilk başkanı üzerinden kişi; başkan yoksa null. */
export function teamToPerson(t: DirectoryTeam): Person | null {
  const lead = t.captains[0];
  if (!lead) return null;
  return {
    id: `t${t.team_id}`,
    logKey: `t${t.team_id}`,
    source: "member",
    name: lead.name,
    sub: t.team_name,
    phone: lead.phone,
    email: lead.email,
    city: t.city,
    userId: lead.id,
    staff: false,
    favorite: false,
    tags: [],
    note: null,
    team: { name: t.team_name, captain: true },
    isNew: false,
    status: lead.status,
    categories: lead.categories,
    route: teamRoute(t.team_id),
    createdAt: t.created_at,
    contact: null,
    member: null,
  };
}
