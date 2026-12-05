import type { TelegramAudioPost } from "./telegram-types";

const CHANNEL = "pastorenoch_messages";
const CHANNEL_URL = `https://t.me/s/${CHANNEL}`;
const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36";
const MAX_PAGES = 5;

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&#039;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function textContent(value: string) {
  return decodeHtml(
    value
      .replace(/<br\s*\/?\s*>/gi, " ")
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

function parseFileSize(value: string): number | null {
  const match = /file\s*size\s*:\s*([\d,.]+)\s*(bytes?|kb|mb|gb)\b/i.exec(value);
  if (!match) return null;

  const amount = Number.parseFloat((match[1] ?? "").replace(/,/g, ""));
  const unit = (match[2] ?? "").toLowerCase();
  const multiplier = unit.startsWith("gb") ? 1_000_000_000 : unit.startsWith("mb") ? 1_000_000 : unit.startsWith("kb") ? 1_000 : 1;
  return Number.isFinite(amount) ? Math.round(amount * multiplier) : null;
}

function blocksFromPage(html: string) {
  const starts = Array.from(html.matchAll(/<div class="tgme_widget_message_wrap\b/g), (match) =>
    match.index,
  ).filter((index): index is number => index !== undefined);

  return starts.map((start, index) => html.slice(start, starts[index + 1] ?? html.length));
}

/** Extract only audio attachments; other channel posts never enter the audio catalog. */
export function parseTelegramAudioPage(html: string): TelegramAudioPost[] {
  const audioPosts: TelegramAudioPost[] = [];

  for (const block of blocksFromPage(html)) {
    const postMatch = /data-post="pastorenoch_messages\/(\d+)"/.exec(block);
    const dateMatch = /<time[^>]*datetime="([^"]+)"/.exec(block);
    if (!postMatch || !dateMatch?.[1]) continue;

    const publishedTime = Date.parse(dateMatch[1]);
    if (!Number.isFinite(publishedTime)) continue;
    const messageId = postMatch[1] ?? "";
    const messageTextMatch = /<div class="tgme_widget_message_text[^\"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(block);
    const messageText = messageTextMatch?.[1] ?? "";
    const summary = textContent(messageText)
      .replace(/file\s*name\s*:\s*[^\s]+(?:\s+[^\s]+)*?(?=\s+file\s*size\s*:|$)/i, "")
      .replace(/file\s*size\s*:\s*[\d,.]+\s*(?:bytes?|kb|mb|gb)\b/i, "")
      .trim();

    const attachments = Array.from(
      block.matchAll(
        /<a class="tgme_widget_message_document_wrap[^\"]*"[^>]*>[\s\S]*?<\/a>/gi,
      ),
    );

    attachments.forEach((match, attachmentIndex) => {
      const attachment = match[0];
      const isAudio =
        /class="tgme_widget_message_document_icon[^\"]*\b(?:audio|voice)\b/i.test(attachment) ||
        /\.(?:mp3|m4a|aac|ogg|opus|wav)(?:\b|$)/i.test(attachment);
      if (!isAudio) return;

      const titleMatch = /<div class="tgme_widget_message_document_title[^\"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(attachment);
      const rawTitle = textContent(titleMatch?.[1] ?? "");
      const title = rawTitle.replace(/\.(?:mp3|m4a|aac|ogg|opus|wav)$/i, "").trim();
      const postUrl = `https://t.me/${CHANNEL}/${messageId}`;

      audioPosts.push({
        sourceId: `${messageId}:${attachmentIndex}`,
        title: title || `Audio message ${messageId}`,
        summary,
        publishedAt: new Date(publishedTime).toISOString(),
        fileSizeBytes: parseFileSize(block),
        sourceUrl: postUrl,
      });
    });
  }

  return audioPosts;
}

function messageIds(html: string) {
  return Array.from(html.matchAll(/data-post="pastorenoch_messages\/(\d+)"/g), (match) =>
    Number(match[1]),
  ).filter((id) => Number.isInteger(id) && id > 0);
}

/** Reads recent public channel pages for audio metadata; no video posts are included. */
export async function fetchTelegramAudioPosts(): Promise<TelegramAudioPost[] | null> {
  const allPosts = new Map<string, TelegramAudioPost>();
  let before: number | undefined;

  for (let pageIndex = 0; pageIndex < MAX_PAGES; pageIndex += 1) {
    const pageUrl = new URL(CHANNEL_URL);
    if (before !== undefined) pageUrl.searchParams.set("before", String(before));

    let html: string | null = null;
    try {
      const response = await fetch(pageUrl, {
        headers: { "user-agent": USER_AGENT },
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) {
        console.error(`Telegram public channel request failed [${response.status}]`);
        if (pageIndex === 0) return null;
        break;
      }
      html = await response.text();
    } catch (error) {
      console.error("Telegram public channel request failed", error);
      if (pageIndex === 0) return null;
      break;
    }

    for (const post of parseTelegramAudioPage(html)) allPosts.set(post.sourceId, post);
    const ids = messageIds(html);
    if (ids.length === 0) break;
    const oldestId = Math.min(...ids);
    if (oldestId === before) break;
    before = oldestId;
  }

  return [...allPosts.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}