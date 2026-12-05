CREATE TABLE public.library_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('youtube', 'telegram')),
  source_id text NOT NULL,
  media_type text NOT NULL CHECK (media_type IN ('video', 'audio')),
  slug text NOT NULL,
  title text NOT NULL,
  series text NOT NULL DEFAULT 'Messages',
  published_at timestamptz NOT NULL,
  summary text NOT NULL DEFAULT '',
  cover_url text,
  cover_fallback_url text,
  source_url text NOT NULL,
  views bigint,
  duration_seconds integer,
  file_size_bytes bigint,
  playback_available boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, source_id),
  UNIQUE (source, slug)
);
GRANT SELECT ON public.library_items TO anon, authenticated;
GRANT ALL ON public.library_items TO service_role;
ALTER TABLE public.library_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view saved library items" ON public.library_items
  FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX library_items_source_type_published_idx
  ON public.library_items (source, media_type, published_at DESC);

CREATE TABLE public.daily_devotionals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  language text NOT NULL,
  devotional_date date NOT NULL,
  slug text NOT NULL,
  title text NOT NULL,
  full_date text NOT NULL,
  cover_url text NOT NULL DEFAULT '',
  excerpt text NOT NULL DEFAULT '',
  body_html text NOT NULL DEFAULT '',
  confession_title text NOT NULL DEFAULT 'Confession',
  confession_html text NOT NULL DEFAULT '',
  further_study text NOT NULL DEFAULT '',
  reading_a text NOT NULL DEFAULT '',
  reading_b text NOT NULL DEFAULT '',
  audio_url text NOT NULL DEFAULT '',
  source_url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (language, devotional_date),
  UNIQUE (language, slug)
);
GRANT SELECT ON public.daily_devotionals TO anon, authenticated;
GRANT ALL ON public.daily_devotionals TO service_role;
ALTER TABLE public.daily_devotionals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view saved devotional readings" ON public.daily_devotionals
  FOR SELECT TO anon, authenticated USING (true);
CREATE INDEX daily_devotionals_language_date_idx
  ON public.daily_devotionals (language, devotional_date DESC);

CREATE TABLE public.library_sync_state (
  source text PRIMARY KEY,
  attempted_at timestamptz NOT NULL DEFAULT now(),
  succeeded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.library_sync_state TO anon, authenticated;
GRANT ALL ON public.library_sync_state TO service_role;
ALTER TABLE public.library_sync_state ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public can view library refresh times" ON public.library_sync_state
  FOR SELECT TO anon, authenticated USING (true);

INSERT INTO public.library_items
  (source, source_id, media_type, slug, title, series, published_at, summary, cover_url, cover_fallback_url, source_url, views)
VALUES
  ('youtube', '9gL7t0VyR7A', 'video', '9gL7t0VyR7A', 'MIDWEEK SERVICE', 'Services', '2026-12-02T19:45:08+00:00', $summary$MIDWEEK SERVICE

#livestreaming
#reachoutworldnigeria
#healingstreamslive
#pastorchrislive
#Miracleseverywhere
#churchonline
#christembassycanada
#Graceliveshere
#christembassyabuja
#yourloveworld
#christian
#churchonline
#pastorenochboamah$summary$, 'https://i.ytimg.com/vi/9gL7t0VyR7A/maxresdefault.jpg', 'https://i.ytimg.com/vi/9gL7t0VyR7A/hqdefault.jpg', 'https://www.youtube.com/watch?v=9gL7t0VyR7A', 5209),
  ('youtube', 'WymERnUcImk', 'video', 'WymERnUcImk', 'LUNCH HOUR SERVICE', 'Services', '2026-12-02T13:34:24+00:00', $summary$LUNCH HOUR SERVICE

#livestreaming
#reachoutworldnigeria
#healingstreamslive
#pastorchrislive
#Miracleseverywhere
#churchonline
#christembassycanada
#Graceliveshere
#christembassyabuja
#yourloveworld
#christian
#churchonline
#pastorenochboamah$summary$, 'https://i.ytimg.com/vi/WymERnUcImk/maxresdefault.jpg', 'https://i.ytimg.com/vi/WymERnUcImk/hqdefault.jpg', 'https://www.youtube.com/watch?v=WymERnUcImk', 4157),
  ('youtube', 'yOHavwUB3us', 'video', 'yOHavwUB3us', 'SUNDAY SERVICE', 'SECOND SERVICE', '2026-11-29T11:55:45+00:00', $summary$SUNDAY SERVICE WITH PASTOR ENOCH BOAMAH

#livestreaming
#reachoutworldnigeria
#healingstreamslive
#pastorchrislive
#Miracleseverywhere
#churchonline
#christembassycanada
#Graceliveshere
#christembassyabuja
#yourloveworld
#christian
#churchonline
#pastorenochboamah$summary$, 'https://i.ytimg.com/vi/yOHavwUB3us/maxresdefault.jpg', 'https://i.ytimg.com/vi/yOHavwUB3us/hqdefault.jpg', 'https://www.youtube.com/watch?v=yOHavwUB3us', 8598),
  ('youtube', 'j2rok0tHzoY', 'video', 'j2rok0tHzoY', '100 DAYS OF OIKODOMEO WITH PASTOR ENOCH BOAMAH', 'Messages', '2026-11-28T17:29:57+00:00', $summary$PRAYER WITH PASTOR ENOCH BOAMAH

#pastorenochboamah$summary$, 'https://i.ytimg.com/vi/j2rok0tHzoY/maxresdefault.jpg', 'https://i.ytimg.com/vi/j2rok0tHzoY/hqdefault.jpg', 'https://www.youtube.com/watch?v=j2rok0tHzoY', 3249),
  ('youtube', 'd3qvbKx2iX8', 'video', 'd3qvbKx2iX8', 'The Doe Of The Dawn', 'Sunday Service', '2026-11-24T11:00:07+00:00', $summary$The Doe Of The Dawn || Sunday Service || 22nd November 2026$summary$, 'https://i.ytimg.com/vi/d3qvbKx2iX8/maxresdefault.jpg', 'https://i.ytimg.com/vi/d3qvbKx2iX8/hqdefault.jpg', 'https://www.youtube.com/watch?v=d3qvbKx2iX8', 8523);

INSERT INTO public.library_sync_state (source, attempted_at, succeeded_at)
VALUES ('youtube', now(), now());