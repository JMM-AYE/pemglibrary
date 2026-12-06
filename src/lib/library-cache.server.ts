import { createClient } from "@supabase/supabase-js";
import type { Database, Tables, TablesInsert } from "@/integrations/supabase/types";
import type { Devotional } from "./rhapsody.server";
import { fetchLibrarySermons } from "./youtube.server";
import type { Sermon } from "./youtube-types";
import { fetchTelegramAudioPosts } from "./telegram.server";
import type { TelegramAudioItem } from "./telegram-types";

const YOUTUBE_REFRESH_MS = 15 * 60 * 1000;
const TELEGRAM_HISTORY_REFRESH_MS = 60 * 60 * 1000;
const DEVOTIONAL_HISTORY_LIMIT = 7;
const TELEGRAM_HISTORY_SOURCE = "telegram_public_history";

type CachedSermon = Pick<
  Tables<"library_items">,
  | "slug"
  | "source_id"
  | "title"
  | "series"
  | "published_at"
  | "summary"
  | "cover_url"
  | "cover_fallback_url"
  | "views"
>;

function publicClient(url: string, key: string) {
  return createClient<Database>(url, key, {
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(
          typeof Request !== "undefined" && input instanceof Request ? input.headers : undefined,
        );
        if (init?.headers) {
          new Headers(init.headers).forEach((value, name) => headers.set(name, value));
        }
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

function mapCachedSermon(row: CachedSermon): Sermon {
  return {
    slug: row.slug,
    videoId: row.source_id,
    title: row.title,
    series: row.series,
    date: row.published_at,
    summary: row.summary,
    cover: row.cover_url ?? "",
    coverFallback: row.cover_fallback_url ?? "",
    views: row.views,
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(row.source_id)}`,
  };
}

function cachedLibrary(sermons: Sermon[]) {
  return {
    sermons,
    series: [...new Set(sermons.map((sermon) => sermon.series))],
  };
}

async function adminClient() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function readSermons(client: ReturnType<typeof publicClient>) {
  const { data, error } = await client
    .from("library_items")
    .select(
      "slug, source_id, title, series, published_at, summary, cover_url, cover_fallback_url, views",
    )
    .eq("source", "youtube")
    .eq("media_type", "video")
    .order("published_at", { ascending: false })
    .limit(800);

  if (error) {
    console.error("Saved video library read failed", error.message);
    return null;
  }
  return (data ?? []).map(mapCachedSermon);
}

function shouldRefresh(attemptedAt: string | null | undefined, ageMs: number, hasItems: boolean) {
  const timestamp = attemptedAt ? Date.parse(attemptedAt) : Number.NaN;
  return !hasItems || !Number.isFinite(timestamp) || Date.now() - timestamp >= ageMs;
}

export async function getSavedSermonLibrary(
  url: string,
  key: string,
  channelIds: readonly string[],
) {
  const client = publicClient(url, key);
  let liveResult: Awaited<ReturnType<typeof fetchLibrarySermons>> | null = null;
  const initialRows = await readSermons(client);

  if (initialRows === null) return await fetchLibrarySermons(channelIds);

  const { data: state, error: stateError } = await client
    .from("library_sync_state")
    .select("attempted_at")
    .eq("source", "youtube")
    .maybeSingle();

  if (shouldRefresh(stateError ? null : state?.attempted_at, YOUTUBE_REFRESH_MS, initialRows.length > 0)) {
    const now = new Date().toISOString();
    try {
      const admin = await adminClient();
      const { error: attemptError } = await admin
        .from("library_sync_state")
        .upsert({ source: "youtube", attempted_at: now, updated_at: now }, { onConflict: "source" });
      if (attemptError) console.error("Video refresh marker could not be saved", attemptError.message);

      liveResult = await fetchLibrarySermons(channelIds);
      if (liveResult.sermons.length > 0) {
        const rows: TablesInsert<"library_items">[] = liveResult.sermons.map((sermon) => ({
          source: "youtube",
          source_id: sermon.videoId,
          media_type: "video",
          slug: sermon.slug,
          title: sermon.title,
          series: sermon.series,
          published_at: sermon.date,
          summary: sermon.summary,
          cover_url: sermon.cover,
          cover_fallback_url: sermon.coverFallback,
          source_url: sermon.url,
          views: sermon.views,
          updated_at: now,
        }));
        const { error: saveError } = await admin
          .from("library_items")
          .upsert(rows, { onConflict: "source,source_id" });
        if (saveError) {
          console.error("Video library refresh could not be saved", saveError.message);
        } else {
          const { error: successError } = await admin
            .from("library_sync_state")
            .update({ succeeded_at: now, updated_at: now })
            .eq("source", "youtube");
          if (successError) console.error("Video refresh time could not be saved", successError.message);
        }
      }
    } catch (error) {
      console.error("Saved video library refresh failed", error);
    }
  }

  const saved = await readSermons(client);
  if (saved?.length) return cachedLibrary(saved);
  if (liveResult) return liveResult;
  return cachedLibrary(initialRows);
}

function mapDevotional(row: Tables<"daily_devotionals">): Devotional {
  return {
    slug: row.slug,
    language: row.language,
    title: row.title,
    date: row.devotional_date,
    fullDate: row.full_date,
    cover: row.cover_url,
    excerpt: row.excerpt,
    bodyHtml: row.body_html,
    confessionTitle: row.confession_title,
    confessionHtml: row.confession_html,
    furtherStudy: row.further_study,
    readingA: row.reading_a,
    readingB: row.reading_b,
    audioUrl: row.audio_url,
    sourceUrl: row.source_url,
  };
}

export async function getSavedDevotionals(
  url: string,
  key: string,
  language: string,
  fresh: Devotional[],
  days = DEVOTIONAL_HISTORY_LIMIT,
) {
  const client = publicClient(url, key);
  if (fresh.length > 0) {
    const now = new Date().toISOString();
    try {
      const admin = await adminClient();
      const rows: TablesInsert<"daily_devotionals">[] = fresh.map((reading) => ({
        language: reading.language,
        devotional_date: reading.date,
        slug: reading.slug,
        title: reading.title,
        full_date: reading.fullDate,
        cover_url: reading.cover,
        excerpt: reading.excerpt,
        body_html: reading.bodyHtml,
        confession_title: reading.confessionTitle,
        confession_html: reading.confessionHtml,
        further_study: reading.furtherStudy,
        reading_a: reading.readingA,
        reading_b: reading.readingB,
        audio_url: reading.audioUrl,
        source_url: reading.sourceUrl,
        updated_at: now,
      }));
      const { error } = await admin
        .from("daily_devotionals")
        .upsert(rows, { onConflict: "language,devotional_date" });
      if (error) console.error("Rhapsody reading could not be saved", error.message);
    } catch (error) {
      console.error("Rhapsody reading could not be saved", error);
    }
  }

  const { data, error } = await client
    .from("daily_devotionals")
    .select("*")
    .eq("language", language)
    .order("devotional_date", { ascending: false })
    .limit(Math.max(1, Math.min(days, 30)));

  if (error) {
    console.error("Saved Rhapsody readings read failed", error.message);
    return fresh;
  }
  return data?.length ? data.map(mapDevotional) : fresh;
}

function mapTelegramAudio(row: Tables<"library_items">): TelegramAudioItem {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    publishedAt: row.published_at,
    fileSizeBytes: row.file_size_bytes,
    sourceUrl: row.source_url,
  };
}

async function readTelegramAudio(client: ReturnType<typeof publicClient>) {
  const { data, error } = await client
    .from("library_items")
    .select("id, slug, title, summary, published_at, file_size_bytes, source_url")
    .eq("source", "telegram")
    .eq("media_type", "audio")
    .order("published_at", { ascending: false })
    .limit(500);

  if (error) {
    console.error("Saved Telegram audio list read failed", error.message);
    return null;
  }
  return (data ?? []).map((row) =>
    mapTelegramAudio({
      ...row,
      cover_url: null,
      cover_fallback_url: null,
      created_at: "",
      duration_seconds: null,
      media_type: "audio",
      playback_available: false,
      published_at: row.published_at,
      series: "Audio Messages",
      source: "telegram",
      source_id: "",
      updated_at: "",
      views: null,
    }),
  );
}

function telegramRows(posts: Awaited<ReturnType<typeof fetchTelegramAudioPosts>>) {
  if (!posts) return [];
  return posts.map<TablesInsert<"library_items">>((post) => ({
    source: "telegram",
    source_id: post.sourceId,
    media_type: "audio",
    slug: `telegram-${post.sourceId.replace(/[^a-zA-Z0-9-]/g, "-")}`,
    title: post.title,
    series: "Audio Messages",
    published_at: post.publishedAt,
    summary: post.summary,
    source_url: post.sourceUrl,
    file_size_bytes: post.fileSizeBytes,
    updated_at: new Date().toISOString(),
  }));
}

export async function getSavedTelegramAudio(url: string, key: string) {
  const client = publicClient(url, key);
  const initialRows = await readTelegramAudio(client);
  if (initialRows === null) return [];

  const { data: state, error: stateError } = await client
    .from("library_sync_state")
    .select("attempted_at")
    .eq("source", TELEGRAM_HISTORY_SOURCE)
    .maybeSingle();

  let freshRows: TelegramAudioItem[] = [];
  if (
    shouldRefresh(
      stateError ? null : state?.attempted_at,
      TELEGRAM_HISTORY_REFRESH_MS,
      initialRows.length > 0,
    )
  ) {
    const now = new Date().toISOString();
    try {
      const admin = await adminClient();
      const { error: attemptError } = await admin
        .from("library_sync_state")
        .upsert(
          { source: TELEGRAM_HISTORY_SOURCE, attempted_at: now, updated_at: now },
          { onConflict: "source" },
        );
      if (attemptError) console.error("Telegram refresh marker could not be saved", attemptError.message);

      const posts = await fetchTelegramAudioPosts();
      if (posts !== null) {
        freshRows = posts.map((post, index) => ({
          id: `${post.sourceId}-${index}`,
          slug: `telegram-${post.sourceId.replace(/[^a-zA-Z0-9-]/g, "-")}`,
          title: post.title,
          summary: post.summary,
          publishedAt: post.publishedAt,
          fileSizeBytes: post.fileSizeBytes,
          sourceUrl: post.sourceUrl,
        }));
        const rows = telegramRows(posts);
        if (rows.length > 0) {
          const { error: saveError } = await admin
            .from("library_items")
            .upsert(rows, { onConflict: "source,source_id" });
          if (saveError) {
            console.error("Telegram audio list could not be saved", saveError.message);
          } else {
            const { error: successError } = await admin
              .from("library_sync_state")
              .update({ succeeded_at: now, updated_at: now })
              .eq("source", TELEGRAM_HISTORY_SOURCE);
            if (successError) console.error("Telegram refresh time could not be saved", successError.message);
          }
        } else {
          const { error: successError } = await admin
            .from("library_sync_state")
            .update({ succeeded_at: now, updated_at: now })
            .eq("source", TELEGRAM_HISTORY_SOURCE);
          if (successError) console.error("Telegram refresh time could not be saved", successError.message);
        }
      }
    } catch (error) {
      console.error("Telegram audio history refresh failed", error);
    }
  }

  const saved = await readTelegramAudio(client);
  if (saved?.length) return saved;
  return freshRows.length > 0 ? freshRows : initialRows;
}