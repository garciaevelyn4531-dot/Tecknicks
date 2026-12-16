REVOKE INSERT, UPDATE, DELETE ON public.platform_settings FROM anon;
GRANT SELECT ON public.platform_settings TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.platform_settings TO authenticated;

DROP POLICY IF EXISTS "Authenticated users can manage platform settings" ON public.platform_settings;
DROP POLICY IF EXISTS "Anon users can insert platform settings" ON public.platform_settings;
DROP POLICY IF EXISTS "Anon users can update platform settings" ON public.platform_settings;
DROP POLICY IF EXISTS "Platform admins can manage settings" ON public.platform_settings;
CREATE POLICY "Platform admins can manage settings"
  ON public.platform_settings
  FOR ALL
  TO authenticated
  USING (private.is_admin(auth.uid()))
  WITH CHECK (private.is_admin(auth.uid()));

INSERT INTO storage.buckets (id, name, public)
VALUES ('platform-media', 'platform-media', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Platform media is publicly readable" ON storage.objects;
DROP POLICY IF EXISTS "Platform admins can upload media" ON storage.objects;
DROP POLICY IF EXISTS "Platform admins can update media" ON storage.objects;
DROP POLICY IF EXISTS "Platform admins can delete media" ON storage.objects;
CREATE POLICY "Platform media is publicly readable"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'platform-media');
CREATE POLICY "Platform admins can upload media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'platform-media' AND private.is_admin(auth.uid()));
CREATE POLICY "Platform admins can update media"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'platform-media' AND private.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'platform-media' AND private.is_admin(auth.uid()));
CREATE POLICY "Platform admins can delete media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'platform-media' AND private.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can upload platform assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update platform assets" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete platform assets" ON storage.objects;
DROP POLICY IF EXISTS "Public can upload certificates" ON storage.objects;
DROP POLICY IF EXISTS "Public can update certificates" ON storage.objects;
DROP POLICY IF EXISTS "Public can delete certificates" ON storage.objects;
DROP POLICY IF EXISTS "Platform admins can delete legacy certificates" ON storage.objects;
CREATE POLICY "Platform admins can delete legacy certificates"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'certificates' AND private.is_admin(auth.uid()));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'testimonial_media'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.testimonial_media;
  END IF;
END;
$$;
