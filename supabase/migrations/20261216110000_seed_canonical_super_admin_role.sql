INSERT INTO public.user_roles (user_id, role)
SELECT user_id, 'admin'::public.app_role
FROM public.profiles
WHERE role = 'admin'
  AND lower(email) = 'admin@tecknick.org'
ON CONFLICT (user_id, role) DO NOTHING;
