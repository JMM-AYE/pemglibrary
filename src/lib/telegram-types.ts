export type TelegramAudioPost = {
  sourceId: string;
  title: string;
  summary: string;
  publishedAt: string;
  fileSizeBytes: number | null;
  sourceUrl: string;
};

export type TelegramAudioItem = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  publishedAt: string;
  fileSizeBytes: number | null;
  sourceUrl: string;
};