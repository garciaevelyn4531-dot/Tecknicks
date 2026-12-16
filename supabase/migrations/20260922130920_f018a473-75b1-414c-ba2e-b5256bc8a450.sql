CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = 'admin'::public.app_role)
$$;
REVOKE ALL ON FUNCTION private.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin(uuid) TO authenticated, service_role;

ALTER POLICY "Admins can delete page content" ON public.page_content USING (private.is_admin(auth.uid()));
ALTER POLICY "Admins can insert page content" ON public.page_content WITH CHECK (private.is_admin(auth.uid()));
ALTER POLICY "Admins can update page content" ON public.page_content USING (private.is_admin(auth.uid())) WITH CHECK (private.is_admin(auth.uid()));
ALTER POLICY "Admins can delete testimonial media" ON public.testimonial_media USING (private.is_admin(auth.uid()));
ALTER POLICY "Admins can insert testimonial media" ON public.testimonial_media WITH CHECK (private.is_admin(auth.uid()));
ALTER POLICY "Admins can update testimonial media" ON public.testimonial_media USING (private.is_admin(auth.uid())) WITH CHECK (private.is_admin(auth.uid()));
ALTER POLICY "Admins can manage warehouse edits" ON public.warehouse_edits USING (private.is_admin(auth.uid())) WITH CHECK (private.is_admin(auth.uid()));

REVOKE EXECUTE ON FUNCTION public.is_admin(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO service_role;