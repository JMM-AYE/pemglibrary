import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ExternalLink, Headphones, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { telegramAudioQueryOptions, formatTelegramDate, formatTelegramFileSize } from "@/lib/telegram";

const DESCRIPTION =
  "Listen to audio messages from Pastor Enoch Messages on Telegram, with titles, dates and links to the original posts.";

export const Route = createFileRoute("/audio/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(telegramAudioQueryOptions),
  head: () => ({
    meta: [
      { title: "Audio Messages — PEMG Library" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Audio Messages — PEMG Library" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AudioPage,
});

function AudioPage() {
  const { data: audio } = useSuspenseQuery(telegramAudioQueryOptions);
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return audio;
    return audio.filter((item) => {
      const searchable = `${item.title} ${item.summary}`.toLowerCase();
      return words.every((word) => searchable.includes(word));
    });
  }, [audio, query]);

  return (
    <main className="mx-auto max-w-5xl px-5 pb-24 pt-36 sm:px-8">
      <p className="eyebrow-cool">Telegram audio</p>
      <h1 className="display mt-4 text-[clamp(2.75rem,8vw,6rem)]">Audio messages</h1>
      <p className="mt-5 max-w-xl text-muted-foreground">
        Audio posts from Pastor Enoch Messages.
      </p>

      <div className="mt-12 flex flex-col gap-4 border-y border-border py-5 sm:flex-row sm:items-center sm:justify-between">
        <label className="relative block w-full sm:max-w-md">
          <span className="sr-only">Search audio messages</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search audio messages"
            className="w-full rounded-full border border-border bg-surface py-3 pl-11 pr-5 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary"
          />
        </label>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {filtered.length} {filtered.length === 1 ? "audio message" : "audio messages"}
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="mt-16 border-b border-border pb-10">
          <p className="text-muted-foreground">
            {audio.length === 0 ? "No audio messages are available right now." : "No audio messages match that search."}
          </p>
          <Link to="/messages" className="mt-5 inline-flex text-sm font-semibold text-primary hover:underline">
            Browse video messages
          </Link>
        </div>
      ) : (
        <ul className="mt-6">
          {filtered.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-5 border-b border-border py-6 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-start gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-border bg-surface text-primary">
                  <Headphones className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="eyebrow-cool">
                    {formatTelegramDate(item.publishedAt)} <span className="text-muted-foreground">·</span>{" "}
                    {formatTelegramFileSize(item.fileSizeBytes)}
                  </p>
                  <h2 className="mt-2 break-words font-display text-lg font-bold leading-snug">
                    {item.title}
                  </h2>
                  {item.summary && (
                    <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{item.summary}</p>
                  )}
                </div>
              </div>
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-primary hover:underline sm:ml-16"
              >
                Listen on Telegram
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}