import { createServerFn } from "@tanstack/react-start";
import { fetchLibrarySermons } from "./youtube.server";
import { PEMG_CHANNEL_IDS } from "./youtube-types";
import { getSavedSermonLibrary } from "./library-cache.server";

export const getSermons = createServerFn({ method: "GET" }).handler(async () => {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return await fetchLibrarySermons(PEMG_CHANNEL_IDS);
  try {
    return await getSavedSermonLibrary(url, key, PEMG_CHANNEL_IDS);
  } catch (error) {
    console.error("Saved video library is unavailable", error);
    return await fetchLibrarySermons(PEMG_CHANNEL_IDS);
  }
});
