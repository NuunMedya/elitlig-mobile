/**
 * PROJE AKIŞI (web Feed.js): ekibi bilgilendirme ve not alma alanı. Duyuru /
 * güncelleme / not paylaşılır; @bahsetme (proje ekibi, @herkes), bağlantı ve
 * fotoğraf eki, yorum, tepki, sabitleme. Gönderi sahibi düzenler / siler; proje
 * sahibi herkesinkini siler. Akış açıkken 20 sn'de bir tazelenir (canlı soket
 * yerine); "Proje sohbet grubu" ekibi Mesajlar'da toplar.
 *
 * Alt çubuktaki (+) yazma kutusunu açar ve odaklar.
 */

import Ionicons from "@expo/vector-icons/Ionicons";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image, Linking, StyleSheet, Text, TextInput, View } from "react-native";

import { ActionSheet, confirmAction, type SheetAction } from "@/components/admin";
import { pickImageFile } from "@/components/admin/team/ImageUpload";
import { Avatar, Button, Chip, ChipGroup, EmptyState, ErrorState, SegmentedControl, SkeletonCard, Touchable, withAlpha } from "@/components/ui";
import { useAppActive } from "@/hooks/useLiveFavoriteCount";
import { errorText } from "@/lib/admin/errors";
import { POST_KIND_META, insertMention, mentionQuery, tokenize } from "@/lib/admin/lifecycleUtils";
import { timeAgo } from "@/lib/admin/projectUtils";
import { uploadFile } from "@/lib/api/chat";
import {
  commentPost,
  createPost,
  getFeed,
  lifecycleKeys,
  markFeedRead,
  openChatGroup,
  reactPost,
  removePost,
  updatePost,
  type FeedPost,
  type FeedView,
  type PostAttachment,
  type PostKind,
} from "@/lib/api/admin/projectLifecycle";
import { colors, fonts, hairline, radius, space, textScale, type } from "@/theme";

import { useProject } from "./ProjectContext";
import { FEED_POLL_MS } from "./useLifecycle";

const sortPosts = (items: FeedPost[]) => [...items].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.id - a.id);

/** Gönderi listesine tek gönderi güncellemesini uygular (yorum ya da üst gönderi). */
function applyPost(items: FeedPost[], post: FeedPost): FeedPost[] {
  if (post.parent_id) {
    return items.map((p) => {
      if (p.id !== post.parent_id) return p;
      const exists = p.comments.some((c) => c.id === post.id);
      return { ...p, comments: exists ? p.comments.map((c) => (c.id === post.id ? post : c)) : [...p.comments, post] };
    });
  }
  const exists = items.some((p) => p.id === post.id);
  if (exists) return items.map((p) => (p.id === post.id ? { ...p, ...post, comments: post.comments ?? p.comments } : p));
  return [{ ...post, comments: post.comments || [] }, ...items];
}

export function Feed() {
  const { data, isOwner, notify, compose } = useProject();
  const router = useRouter();
  const queryClient = useQueryClient();
  const appActive = useAppActive();
  const pid = data.item.id;
  const [feed, setFeed] = useState<FeedView | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [kind, setKind] = useState("");
  const [more, setMore] = useState(false);
  const [opening, setOpening] = useState(false);
  const [focusNonce, setFocusNonce] = useState(0);
  const loadRef = useRef(0);

  const load = useCallback(
    async (silent = false) => {
      const stamp = ++loadRef.current;
      try {
        const res = await getFeed(pid, kind ? { kind } : undefined);
        if (stamp !== loadRef.current) return;
        if (!Array.isArray(res?.items) || !Array.isArray(res?.team)) throw new Error("Akış beklenen biçimde gelmedi.");
        setFeed(res);
        setError(null);
        if (res.unread) {
          void markFeedRead(pid).then(() => queryClient.setQueryData(lifecycleKeys.unread(pid), 0)).catch(() => undefined);
        }
      } catch (err) {
        if (!silent) setError(err);
      }
    },
    [pid, kind, queryClient]
  );
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!appActive) return undefined;
    const t = setInterval(() => void load(true), FEED_POLL_MS);
    return () => clearInterval(t);
  }, [appActive, load]);
  useEffect(() => {
    if (compose?.kind === "post") setFocusNonce(compose.nonce);
  }, [compose?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const names = useMemo(() => (feed?.team || []).map((m) => m.name), [feed?.team]);
  const myId = useMemo(() => {
    const mine = feed?.items.find((p) => p.mine) ?? feed?.items.flatMap((p) => p.comments).find((c) => c.mine);
    return mine?.created_by ?? null;
  }, [feed]);

  if (!feed) {
    if (error) return <ErrorState error={error} onRetry={() => void load()} variant="inline" />;
    return (
      <>
        <SkeletonCard />
        <SkeletonCard />
      </>
    );
  }

  const change = (item: FeedPost) => setFeed((f) => (f ? { ...f, items: sortPosts(applyPost(f.items, item)) } : f));
  const removed = (item: FeedPost) => {
    setFeed((f) =>
      f
        ? {
            ...f,
            items: item.parent_id ? f.items.map((p) => (p.id === item.parent_id ? { ...p, comments: p.comments.filter((c) => c.id !== item.id) } : p)) : f.items.filter((p) => p.id !== item.id),
          }
        : f
    );
    notify("Silindi.");
  };
  const loadMore = async () => {
    setMore(true);
    try {
      const res = await getFeed(pid, { before: feed.next_before, ...(kind ? { kind } : {}) });
      setFeed((f) => (f ? { ...f, items: [...f.items, ...res.items.filter((p) => !p.pinned)], has_more: res.has_more, next_before: res.next_before } : f));
    } catch (err) {
      notify(errorText(err, "Daha eski gönderiler yüklenemedi."), "danger");
    } finally {
      setMore(false);
    }
  };
  const openChat = async () => {
    setOpening(true);
    try {
      const res = await openChatGroup(pid);
      if (res.skipped_members?.length) notify(`${res.skipped_members.map((m) => m.name).join(", ")} sohbete eklenemedi (mesaj kabul etmiyor).`, "danger");
      if (res.conversation_id) router.push(`/yonetim/sohbet/${res.conversation_id}` as never);
    } catch (err) {
      notify(errorText(err, "Sohbet grubu açılamadı."), "danger");
    } finally {
      setOpening(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <Composer feed={feed} focusNonce={focusNonce} onPosted={(item) => setFeed((f) => (f ? { ...f, items: sortPosts([{ ...item, comments: [] }, ...f.items]) } : f))} />

      <View style={styles.team}>
        <View style={styles.faces}>
          {feed.team.slice(0, 6).map((m) => (
            <Avatar key={m.user_id} name={m.name} size={28} />
          ))}
        </View>
        <Text style={styles.muted} numberOfLines={1} {...textScale.dense}>
          {feed.team.length} kişilik proje ekibi
        </Text>
        <View style={styles.flex} />
        <Button label={feed.chat_conversation_id ? "Sohbeti aç" : "Sohbet grubu"} icon="chatbubbles-outline" size="sm" variant="secondary" onPress={() => void openChat()} loading={opening} disabled={feed.team.length < 2} />
      </View>

      <SegmentedControl
        items={[
          { key: "", label: "Tümü" },
          { key: "announcement", label: "Duyuru" },
          { key: "update", label: "Güncelleme" },
          { key: "note", label: "Not" },
        ]}
        value={kind}
        onChange={setKind}
        size="sm"
      />

      {!feed.items.length ? (
        <EmptyState variant="inline" icon="chatbubbles-outline" title={kind ? "Bu türde gönderi yok" : "Akış henüz boş"} body="Gelişmeleri, kararları ve notları ekibinizle paylaşın. @ ile ekipten birinden bahsedin; Yapılacaklar listesine düşer." />
      ) : (
        <>
          {feed.items.map((p) => (
            <PostCard key={p.id} post={p} feed={feed} names={names} isOwner={isOwner} me={myId} onChanged={change} onRemoved={removed} />
          ))}
          {feed.has_more ? <Button label="Daha eski gönderiler" variant="ghost" onPress={() => void loadMore()} loading={more} /> : null}
        </>
      )}
    </View>
  );
}

/* ---------------------------- yazma kutusu ---------------------------- */

function MentionInput({
  value,
  onChange,
  team,
  placeholder,
  minHeight = 72,
  autoFocusNonce,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  team: FeedView["team"];
  placeholder: string;
  minHeight?: number;
  autoFocusNonce?: number;
  label: string;
}) {
  const ref = useRef<TextInput>(null);
  const [caret, setCaret] = useState(0);
  const q = mentionQuery(value, caret);
  const options = useMemo(() => {
    if (!q) return [];
    const needle = q.query.toLocaleLowerCase("tr-TR");
    return [
      ...team.filter((m) => m.name.toLocaleLowerCase("tr-TR").split(/\s+/).some((w) => w.startsWith(needle))).slice(0, 6).map((m) => m.name),
      ...("herkes".startsWith(needle) ? ["herkes"] : []),
    ];
  }, [q, team]);
  useEffect(() => {
    if (autoFocusNonce) {
      const t = setTimeout(() => ref.current?.focus(), 250);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [autoFocusNonce]);
  return (
    <View style={styles.mention}>
      <TextInput
        ref={ref}
        value={value}
        onChangeText={onChange}
        onSelectionChange={(e) => setCaret(e.nativeEvent.selection.start)}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        multiline
        style={[styles.input, { minHeight }]}
        accessibilityLabel={label}
        textAlignVertical="top"
      />
      {options.length ? (
        <ChipGroup contentPadding={0}>
          {options.map((name) => (
            <Chip
              key={name}
              label={`@${name}`}
              icon="at"
              size="sm"
              onPress={() => {
                const next = insertMention(value, name, caret);
                onChange(next);
                setCaret(next.length);
              }}
            />
          ))}
        </ChipGroup>
      ) : null}
    </View>
  );
}

function Composer({ feed, focusNonce, onPosted }: { feed: FeedView; focusNonce: number; onPosted: (p: FeedPost) => void }) {
  const { data, notify } = useProject();
  const [kind, setKind] = useState<PostKind>("update");
  const [body, setBody] = useState("");
  const [links, setLinks] = useState<{ url: string }[]>([]);
  const [linkDraft, setLinkDraft] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [files, setFiles] = useState<PostAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const kinds = feed.kinds.filter((k) => feed.can_announce || k.key !== "announcement").filter((k) => k.key !== "comment");
  const ready = Boolean(body.trim() || links.length || files.length);

  const addLink = () => {
    const url = linkDraft.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) {
      notify("Bağlantı http:// ya da https:// ile başlamalı.", "danger");
      return;
    }
    setLinks((l) => [...l, { url }]);
    setLinkDraft("");
    setShowLink(false);
  };
  const attach = async () => {
    const file = await pickImageFile("akis");
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadFile(file);
      setFiles((f) => [...f, { url: res.url, name: res.name || file.name, is_image: res.is_image }]);
    } catch (err) {
      notify(errorText(err, "Dosya yüklenemedi."), "danger");
    } finally {
      setUploading(false);
    }
  };
  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const res = await createPost(data.item.id, { kind, body, links, attachments: files });
      setBody("");
      setLinks([]);
      setFiles([]);
      onPosted(res.item);
      notify(res.item.mentions?.length ? `${res.item.mentions.length} kişiye bildirildi (Yapılacaklar).` : "Paylaşıldı.");
    } catch (err) {
      notify(errorText(err, "Paylaşılamadı."), "danger");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <ChipGroup contentPadding={0}>
        {kinds.map((k) => (
          <Chip key={k.key} label={k.label} icon={POST_KIND_META[k.key].icon} size="sm" selected={kind === k.key} onPress={() => setKind(k.key)} />
        ))}
      </ChipGroup>
      <MentionInput
        value={body}
        onChange={setBody}
        team={feed.team}
        label="Gönderi metni"
        autoFocusNonce={focusNonce}
        placeholder={kind === "announcement" ? "Ekibe duyuru… (@ ile kişi, @herkes ile tüm ekip)" : "Gelişmeyi paylaşın ya da not alın… (@ ile bahsedin)"}
      />
      {files.length || links.length ? (
        <View style={styles.attRow}>
          {files.map((f, i) => (
            <Chip key={f.url} label={f.name} icon="document-outline" size="sm" onDismiss={() => setFiles((x) => x.filter((_, j) => j !== i))} />
          ))}
          {links.map((l, i) => (
            <Chip key={l.url} label={l.url.replace(/^https?:\/\//, "").slice(0, 28)} icon="link-outline" size="sm" onDismiss={() => setLinks((x) => x.filter((_, j) => j !== i))} />
          ))}
        </View>
      ) : null}
      {showLink ? (
        <View style={styles.linkRow}>
          <TextInput
            value={linkDraft}
            onChangeText={setLinkDraft}
            placeholder="https://…"
            placeholderTextColor={colors.textTertiary}
            autoCapitalize="none"
            keyboardType="url"
            style={[styles.input, styles.linkInput]}
            onSubmitEditing={addLink}
            accessibilityLabel="Bağlantı ekle"
          />
          <Button label="Ekle" size="sm" variant="secondary" onPress={addLink} disabled={!linkDraft.trim()} />
        </View>
      ) : null}
      <View style={styles.bar}>
        <Touchable feedback="icon" haptic="light" onPress={() => setShowLink((s) => !s)} style={styles.tool} accessibilityRole="button" accessibilityLabel="Bağlantı ekle">
          <Ionicons name="link-outline" size={22} color={colors.textSecondary} />
        </Touchable>
        <Touchable feedback="icon" haptic="light" onPress={() => void attach()} disabled={uploading} style={styles.tool} accessibilityRole="button" accessibilityLabel="Fotoğraf ekle">
          <Ionicons name={uploading ? "hourglass-outline" : "image-outline"} size={22} color={colors.textSecondary} />
        </Touchable>
        <View style={styles.flex} />
        <Button label="Paylaş" icon="paper-plane" size="sm" onPress={() => void submit()} loading={busy} disabled={!ready || uploading} haptic="success" />
      </View>
    </View>
  );
}

/* ------------------------------ gönderi ------------------------------ */

function Body({ text, names }: { text: string; names: string[] }) {
  return (
    <Text style={styles.postBody} {...textScale.long} selectable>
      {tokenize(text, names).map((t, i) =>
        t.type === "url" ? (
          <Text key={i} style={styles.url} onPress={() => void Linking.openURL(t.text)} accessibilityRole="link">
            {t.text}
          </Text>
        ) : t.type === "mention" ? (
          <Text key={i} style={styles.at}>
            {t.text}
          </Text>
        ) : (
          <React.Fragment key={i}>{t.text}</React.Fragment>
        )
      )}
    </Text>
  );
}

function Attachments({ links = [], attachments = [] }: { links?: FeedPost["links"]; attachments?: PostAttachment[] }) {
  if (!links.length && !attachments.length) return null;
  return (
    <View style={styles.att}>
      {attachments.filter((a) => a.is_image).map((a) => (
        <Touchable key={a.url} onPress={() => void Linking.openURL(a.url)} accessibilityRole="imagebutton" accessibilityLabel={`${a.name} görselini aç`}>
          <Image source={{ uri: a.url }} style={styles.img} resizeMode="cover" />
        </Touchable>
      ))}
      <View style={styles.attRow}>
        {attachments.filter((a) => !a.is_image).map((a) => (
          <Chip key={a.url} label={a.name} icon="document-outline" size="sm" onPress={() => void Linking.openURL(a.url)} />
        ))}
        {links.map((l) => (
          <Chip key={l.url} label={l.label || l.url.replace(/^https?:\/\//, "").slice(0, 28)} icon="link-outline" size="sm" onPress={() => void Linking.openURL(l.url)} />
        ))}
      </View>
    </View>
  );
}

function Reactions({ post, reactions, onReact }: { post: FeedPost; reactions: string[]; onReact: (post: FeedPost, emoji: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.react}>
      {post.reactions.map((r) => (
        <Touchable
          key={r.emoji}
          feedback="chip"
          haptic="light"
          onPress={() => onReact(post, r.emoji)}
          style={[styles.reactChip, r.mine ? styles.reactMine : null]}
          accessibilityRole="button"
          accessibilityLabel={`${r.emoji} ${r.count} kişi${r.mine ? ", sizin tepkiniz" : ""}`}
        >
          <Text style={styles.reactText} {...textScale.badge}>
            {r.emoji} {r.count}
          </Text>
        </Touchable>
      ))}
      <Touchable feedback="chip" haptic="selection" onPress={() => setOpen((o) => !o)} style={styles.reactChip} accessibilityRole="button" accessibilityLabel="Tepki ekle" accessibilityState={{ expanded: open }}>
        <Ionicons name="happy-outline" size={18} color={colors.textSecondary} />
      </Touchable>
      {open
        ? reactions.map((e) => (
            <Touchable
              key={e}
              feedback="chip"
              haptic="light"
              onPress={() => {
                setOpen(false);
                onReact(post, e);
              }}
              style={styles.reactChip}
              accessibilityRole="button"
              accessibilityLabel={`${e} tepkisi`}
            >
              <Text style={styles.reactText} {...textScale.badge}>
                {e}
              </Text>
            </Touchable>
          ))
        : null}
    </View>
  );
}

function PostCard({ post, feed, names, me, isOwner, onChanged, onRemoved }: { post: FeedPost; feed: FeedView; names: string[]; me: number | null; isOwner: boolean; onChanged: (p: FeedPost) => void; onRemoved: (p: FeedPost) => void }) {
  const { data, notify } = useProject();
  const pid = data.item.id;
  const [reply, setReply] = useState("");
  const [showReply, setShowReply] = useState(post.comments.length > 0 && post.comments.length <= 2);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [menu, setMenu] = useState(false);
  const meta = POST_KIND_META[post.kind] || POST_KIND_META.note;
  const mine = post.mine ?? (me != null && Number(post.created_by) === Number(me));

  const react = async (target: FeedPost, emoji: string) => {
    try {
      const res = await reactPost(pid, target.id, emoji);
      onChanged(target.parent_id ? res.item : { ...res.item, comments: post.comments });
    } catch (err) {
      notify(errorText(err, "Tepki eklenemedi."), "danger");
    }
  };
  const sendReply = async () => {
    if (!reply.trim()) return;
    try {
      const res = await commentPost(pid, post.id, { body: reply });
      onChanged(res.item);
      setReply("");
    } catch (err) {
      notify(errorText(err, "Yorum gönderilemedi."), "danger");
    }
  };
  const patch = async (body: { body?: string; pinned?: boolean }, ok?: string) => {
    try {
      const res = await updatePost(pid, post.id, body);
      onChanged({ ...res.item, comments: post.comments });
      if (ok) notify(ok);
      return true;
    } catch (err) {
      notify(errorText(err, "Güncellenemedi."), "danger");
      return false;
    }
  };
  const remove = async (target: FeedPost) => {
    const ok = await confirmAction({ title: target.parent_id ? "Yorum silinsin mi?" : "Gönderi silinsin mi?", message: target.parent_id ? undefined : "Gönderi ve yorumları silinecek.", confirmLabel: "Sil", destructive: true });
    if (!ok) return;
    try {
      await removePost(pid, target.id);
      onRemoved(target);
    } catch (err) {
      notify(errorText(err, "Silinemedi."), "danger");
    }
  };
  const actions: SheetAction[] = [
    { label: post.pinned ? "Sabitlemeyi kaldır" : "En üste sabitle", icon: "pin-outline", hidden: !feed.can_pin, onPress: () => void patch({ pinned: !post.pinned }, post.pinned ? "Sabitleme kaldırıldı." : "Gönderi sabitlendi.") },
    { label: "Düzenle", icon: "create-outline", hidden: !mine, onPress: () => { setDraft(post.body); setEditing(true); } },
    { label: "Sil", icon: "trash-outline", danger: true, hidden: !(mine || isOwner), onPress: () => void remove(post) },
  ];
  const hasMenu = actions.some((a) => !a.hidden);

  return (
    <View style={[styles.post, { borderLeftColor: meta.color }, post.pinned ? styles.pinned : null]} accessible={false}>
      <View style={styles.postHead}>
        <Avatar name={post.author_name || "?"} size={36} />
        <View style={styles.flex}>
          <Text style={styles.author} numberOfLines={1} {...textScale.dense}>
            {post.author_name || "Ekip üyesi"}
          </Text>
          <Text style={styles.muted} numberOfLines={1} {...textScale.badge}>
            {timeAgo(post.created_at)}
            {post.edited_at ? " · düzenlendi" : ""}
          </Text>
        </View>
        {post.unread ? <Text style={styles.fresh} {...textScale.badge}>Yeni</Text> : null}
        <View style={[styles.kind, { backgroundColor: withAlpha(meta.color, 0.14) }]}>
          <Ionicons name={meta.icon} size={12} color={meta.color} />
          <Text style={[styles.kindText, { color: meta.color }]} {...textScale.badge}>
            {meta.label}
          </Text>
        </View>
        {post.pinned ? <Ionicons name="pin" size={14} color={colors.textTertiary} accessibilityLabel="Sabitlendi" /> : null}
        {hasMenu ? (
          <Touchable feedback="icon" onPress={() => setMenu(true)} style={styles.tool} accessibilityRole="button" accessibilityLabel="Gönderi işlemleri">
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
          </Touchable>
        ) : null}
      </View>

      {editing ? (
        <View style={styles.edit}>
          <MentionInput value={draft} onChange={setDraft} team={feed.team} label="Gönderiyi düzenle" placeholder="" minHeight={60} />
          <View style={styles.bar}>
            <View style={styles.flex} />
            <Button label="Vazgeç" size="sm" variant="ghost" onPress={() => setEditing(false)} />
            <Button label="Kaydet" size="sm" onPress={async () => { if (await patch({ body: draft })) setEditing(false); }} />
          </View>
        </View>
      ) : post.body ? (
        <Body text={post.body} names={names} />
      ) : null}
      <Attachments links={post.links} attachments={post.attachments} />

      <View style={styles.bar}>
        <View style={styles.flex}>
          <Reactions post={post} reactions={feed.reactions} onReact={react} />
        </View>
        <Touchable onPress={() => setShowReply((s) => !s)} style={styles.replyBtn} accessibilityRole="button" accessibilityState={{ expanded: showReply }}>
          <Ionicons name="chatbubble-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.link} {...textScale.dense}>
            {post.comments.length ? `${post.comments.length} yorum` : "Yorum"}
          </Text>
        </Touchable>
      </View>

      {showReply ? (
        <View style={styles.thread}>
          {post.comments.map((c) => (
            <View key={c.id} style={styles.comment}>
              <Avatar name={c.author_name || "?"} size={26} />
              <View style={styles.flex}>
                <View style={styles.commentHead}>
                  <Text style={styles.author} numberOfLines={1} {...textScale.dense}>
                    {c.author_name}
                  </Text>
                  <Text style={styles.muted} {...textScale.badge}>
                    {timeAgo(c.created_at)}
                  </Text>
                  <View style={styles.flex} />
                  {c.mine || isOwner ? (
                    <Touchable feedback="icon" onPress={() => void remove(c)} style={styles.tool} accessibilityRole="button" accessibilityLabel="Yorumu sil">
                      <Ionicons name="close" size={16} color={colors.textTertiary} />
                    </Touchable>
                  ) : null}
                </View>
                <Body text={c.body} names={names} />
                <Attachments links={c.links} attachments={c.attachments} />
                <Reactions post={c} reactions={feed.reactions} onReact={react} />
              </View>
            </View>
          ))}
          <MentionInput value={reply} onChange={setReply} team={feed.team} label="Yorum yaz" placeholder="Yanıt yazın…" minHeight={44} />
          <View style={styles.bar}>
            <View style={styles.flex} />
            <Button label="Gönder" size="sm" icon="send" onPress={() => void sendReply()} disabled={!reply.trim()} />
          </View>
        </View>
      ) : null}

      <ActionSheet visible={menu} onClose={() => setMenu(false)} title="Gönderi" actions={actions} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  wrap: { gap: space.md },
  muted: { ...type.caption, color: colors.textSecondary },
  link: { ...type.label, color: colors.brandAccent },
  card: { gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border },
  mention: { gap: space.xs },
  input: { ...type.body, fontFamily: fonts.regular, color: colors.textPrimary, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.surface2, ...({ outlineStyle: "none" } as object) },
  linkRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  linkInput: { flex: 1 },
  attRow: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  bar: { flexDirection: "row", alignItems: "center", gap: space.xs },
  tool: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  team: { flexDirection: "row", alignItems: "center", gap: space.sm },
  faces: { flexDirection: "row", gap: -space.xs },
  post: { gap: space.sm, padding: space.md, borderRadius: radius.xl, backgroundColor: colors.surface1, borderWidth: hairline, borderColor: colors.border, borderLeftWidth: 3 },
  pinned: { backgroundColor: colors.brandDim },
  postHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  author: { ...type.h4, color: colors.textPrimary, flexShrink: 1 },
  fresh: { ...type.labelXs, color: colors.brandAccent },
  kind: { flexDirection: "row", alignItems: "center", gap: space.xxs, paddingHorizontal: space.sm, paddingVertical: space.xxs, borderRadius: radius.pill },
  kindText: { ...type.labelXs },
  postBody: { ...type.body, color: colors.textPrimary },
  url: { color: colors.brandAccent, textDecorationLine: "underline" },
  at: { color: colors.brandAccent, fontFamily: fonts.semibold },
  att: { gap: space.xs },
  img: { width: "100%", height: 180, borderRadius: radius.lg, backgroundColor: colors.surface2 },
  react: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs },
  reactChip: { minHeight: 36, minWidth: 40, paddingHorizontal: space.sm, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  reactMine: { backgroundColor: colors.brandDim },
  reactText: { ...type.labelSm, color: colors.textPrimary },
  replyBtn: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: 44, paddingHorizontal: space.sm },
  thread: { gap: space.sm, paddingTop: space.xs, borderTopWidth: hairline, borderTopColor: colors.separator },
  comment: { flexDirection: "row", gap: space.sm },
  commentHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  edit: { gap: space.sm },
});
