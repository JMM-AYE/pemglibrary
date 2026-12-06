import { devotionalSlug } from "./devotional-slug";

const HOME = "https://read.rhapsodyofrealities.org/";
const LANGUAGE_LIST = `${HOME}api/list-ror-translations`;
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36";

export const DEFAULT_LANGUAGE = "english";

export type Devotional = {
  slug: string;
  language: string;
  title: string;
  date: string;
  fullDate: string;
  cover: string;
  excerpt: string;
  bodyHtml: string;
  confessionTitle: string;
  confessionHtml: string;
  furtherStudy: string;
  readingA: string;
  readingB: string;
  audioUrl: string;
  sourceUrl: string;
};

type ArticlePayload = Record<string, unknown>;
type DailyPayload = {
  date?: string;
  article?: ArticlePayload;
  translation?: ArticlePayload;
};

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

function valueOf(entry: ArticlePayload, key: string) {
  const value = entry[key];
  return typeof value === "string" ? value : "";
}

function audioUrlFor(date: string) {
  const [year, month, day] = date.split("-");
  const monthName = MONTHS[Number.parseInt(month ?? "1", 10) - 1] ?? MONTHS[0];
  return `https://roraudio.b-cdn.net/${year}/${monthName}/${day}.mp3`;
}

function decodeHtml(value: string) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#8217;|&rsquo;/g, "’")
    .replace(/&#8216;|&lsquo;/g, "‘")
    .replace(/&#8211;/g, "–")
    .replace(/&#8212;/g, "—")
    .replace(/&#39;|&#x27;|&#039;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function stripHtml(value: string) {
  return decodeHtml(value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());
}

function safeHtml(value: string) {
  return decodeHtml(value)
    .replace(/<(script|style|iframe|object|embed|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/\s+on[a-z0-9_-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/\s+(href|src)\s*=\s*(["'])\s*javascript:[\s\S]*?\2/gi, "");
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizeLanguage(language: string) {
  const cleaned = language.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 60);
  return cleaned || DEFAULT_LANGUAGE;
}

async function fetchPage(language: string): Promise<Devotional | null> {
  const url = new URL(HOME);
  if (language !== DEFAULT_LANGUAGE) url.searchParams.set("lang", language);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { "user-agent": USER_AGENT, "accept-language": "en" },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        console.error(`Rhapsody page request failed [${response.status}]`);
        if (attempt === 0 && response.status >= 500) continue;
        return null;
      }

      const html = await response.text();
      const match = /window\.dailyDevotional\s*=\s*(\{[\s\S]*?\});/.exec(html);
      if (!match?.[1]) return null;

      const page = JSON.parse(match[1]) as DailyPayload;
      const entry = language === DEFAULT_LANGUAGE ? page.article : page.translation;
      if (!entry || !valueOf(entry, "title")) return null;

      const date = valueOf(entry, "upload_date") || page.date || "";
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

      const title = valueOf(entry, "title");
      const bodyHtml = safeHtml(valueOf(entry, "content_body"));
      const confession = valueOf(entry, "confession_or_prayer");
      const confessionHtml = confession.startsWith("<")
        ? safeHtml(confession)
        : confession
          ? `<p>${escapeHtml(confession).replace(/\n/g, "<br />")}</p>`
          : "";
      const sourceUrl =
        language === DEFAULT_LANGUAGE ? HOME : `${HOME}?lang=${encodeURIComponent(language)}`;

      return {
        slug: devotionalSlug(language, date, title),
        language,
        title,
        date,
        fullDate: valueOf(entry, "upload_date") || date,
        cover: valueOf(entry, "photo_link"),
        excerpt: (valueOf(entry, "excerpt") ? stripHtml(valueOf(entry, "excerpt")) : stripHtml(bodyHtml)).slice(0, 220),
        bodyHtml,
        confessionTitle: valueOf(entry, "option") || "Confession",
        confessionHtml,
        furtherStudy: stripHtml(valueOf(entry, "further_study")),
        readingA: stripHtml(valueOf(entry, "one_yearbb")),
        readingB: stripHtml(valueOf(entry, "two_yearbb")),
        audioUrl: language === DEFAULT_LANGUAGE ? audioUrlFor(date) : "",
        sourceUrl,
      };
    } catch (error) {
      console.error("Rhapsody page request failed", error);
      if (attempt === 1) return null;
    }
  }

  return null;
}

type CachedReading = { at: number; value: Devotional[] };
const readingCache = new Map<string, CachedReading>();
const readingInflight = new Map<string, Promise<Devotional[]>>();
const READING_TTL_MS = 30 * 60 * 1000;

/** The current edition is embedded in the public reading page; the old token API is retired. */
export async function fetchDevotionals(
  _days = 7,
  language: string = DEFAULT_LANGUAGE,
): Promise<Devotional[]> {
  const lang = normalizeLanguage(language || DEFAULT_LANGUAGE);
  const cached = readingCache.get(lang);
  if (cached && Date.now() - cached.at < READING_TTL_MS) return cached.value;

  const pending = readingInflight.get(lang);
  if (pending) return pending;

  const request = fetchPage(lang)
    .then((reading) => {
      const value = reading ? [reading] : (readingCache.get(lang)?.value ?? []);
      if (value.length > 0) readingCache.set(lang, { at: Date.now(), value });
      return value;
    })
    .catch((error: unknown) => {
      console.error("Rhapsody devotional fetch failed", error);
      return readingCache.get(lang)?.value ?? [];
    })
    .finally(() => readingInflight.delete(lang));

  readingInflight.set(lang, request);
  return request;
}

let languageCache: { at: number; value: string[] } | null = null;
const LANGUAGE_TTL_MS = 24 * 60 * 60 * 1000;

/** The language directory is a public JSON list and no longer needs the old page token. */
export async function fetchLanguages(): Promise<string[]> {
  if (languageCache && Date.now() - languageCache.at < LANGUAGE_TTL_MS) return languageCache.value;
  try {
    const response = await fetch(LANGUAGE_LIST, {
      headers: { "user-agent": USER_AGENT, accept: "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return languageCache?.value ?? [DEFAULT_LANGUAGE];
    const payload = (await response.json()) as { languages?: unknown[] };
    const languages = (payload.languages ?? [])
      .filter((language): language is string => typeof language === "string")
      .map(normalizeLanguage)
      .filter(Boolean);
    const value = Array.from(new Set([DEFAULT_LANGUAGE, ...languages]));
    languageCache = { at: Date.now(), value };
    return value;
  } catch (error) {
    console.error("Rhapsody language list request failed", error);
    return languageCache?.value ?? [DEFAULT_LANGUAGE];
  }
}