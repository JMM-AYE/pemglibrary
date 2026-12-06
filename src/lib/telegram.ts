import { queryOptions } from "@tanstack/react-query";
import { getTelegramAudio } from "./telegram.functions";

export const telegramAudioQueryOptions = queryOptions({
  queryKey: ["telegram-audio"],
  queryFn: () => getTelegramAudio(),
  staleTime: 1000 * 60 * 15,
});

export function formatTelegramDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatTelegramFileSize(bytes: number | null) {
  if (bytes === null || !Number.isFinite(bytes)) return "Audio message";
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`;
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${Math.round(bytes / 1_000)} KB`;
  return `${bytes} bytes`;
}