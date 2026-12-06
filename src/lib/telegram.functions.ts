import { createServerFn } from "@tanstack/react-start";
import { getSavedTelegramAudio } from "./library-cache.server";

export const getTelegramAudio = createServerFn({ method: "GET" }).handler(async () => {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return [];
  try {
    return await getSavedTelegramAudio(url, key);
  } catch (error) {
    console.error("Telegram audio list is unavailable", error);
    return [];
  }
});