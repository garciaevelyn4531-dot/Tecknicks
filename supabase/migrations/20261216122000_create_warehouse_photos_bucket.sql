INSERT INTO storage.buckets (id, name, public)
VALUES ('warehouse-photos', 'warehouse-photos', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'warehouse_edits'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.warehouse_edits;
  END IF;
END;
$$;
