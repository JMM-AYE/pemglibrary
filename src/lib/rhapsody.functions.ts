import { createServerFn } from "@tanstack/react-start";
import { fetchDevotionals, fetchLanguages, DEFAULT_LANGUAGE } from "./rhapsody.server";
import { getSavedDevotionals } from "./library-cache.server";

export const getDevotionals = createServerFn({ method: "GET" })
  .inputValidator((data: { language?: string } | undefined) => ({
    language: (data?.language ?? DEFAULT_LANGUAGE).toLowerCase().slice(0, 60),
  }))
  .handler(async ({ data }) => {
    const fresh = await fetchDevotionals(7, data.language);
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) return fresh;
    try {
      return await getSavedDevotionals(url, key, data.language, fresh, 7);
    } catch (error) {
      console.error("Saved Rhapsody readings are unavailable", error);
      return fresh;
    }
  });

export const getDevotionalLanguages = createServerFn({ method: "GET" }).handler(async () => {
  return await fetchLanguages();
});
