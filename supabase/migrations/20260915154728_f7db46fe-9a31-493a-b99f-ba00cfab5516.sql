-- Create profiles table for user data
CREATE TABLE public.profiles (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL UNIQUE,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  phone TEXT DEFAULT '',
  membership TEXT NOT NULL DEFAULT 'normal',
  balance NUMERIC NOT NULL DEFAULT 0,
  credit_score INTEGER NOT NULL DEFAULT 100,
  referred_by TEXT DEFAULT '',
  invitation_code TEXT NOT NULL UNIQUE,
  location TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active',
  transaction_password TEXT NOT NULL DEFAULT '',
  avatar_url TEXT DEFAULT '',
  is_training BOOLEAN NOT NULL DEFAULT false,
  on_hold_balance numeric NOT NULL DEFAULT 0,
  negative_cleared boolean NOT NULL DEFAULT false,
  role text NOT NULL DEFAULT 'user',
  referral_commission_enabled boolean NOT NULL DEFAULT false,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT ON public.profiles TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view all profiles" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Anon can lookup profiles by username" ON public.profiles FOR SELECT TO anon USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Authenticated users can delete profiles" ON public.profiles FOR DELETE TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (user_id, name, username, email, invitation_code, transaction_password, balance, credit_score)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'name', ''),
    COALESCE(NEW.raw_user_meta_data ->> 'username', ''),
    NEW.email,
    'SH' || upper(substr(md5(random()::text), 1, 6)),
    COALESCE(NEW.raw_user_meta_data ->> 'transaction_password', ''),
    COALESCE((NEW.raw_user_meta_data ->> 'initial_balance')::numeric, 0),
    100
  );
  RETURN NEW;
END;
$function$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Transactions
CREATE TABLE public.transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  type text NOT NULL DEFAULT 'deposit',
  crypto text NOT NULL DEFAULT '',
  amount numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending',
  tracking text NOT NULL DEFAULT '',
  date text NOT NULL DEFAULT '',
  tx_hash text NOT NULL DEFAULT '',
  proof_image text DEFAULT '',
  wallet_address text DEFAULT '',
  upgrade_to text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.transactions TO authenticated;
GRANT ALL ON public.transactions TO service_role;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view all transactions" ON public.transactions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert transactions" ON public.transactions FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update transactions" ON public.transactions FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete transactions" ON public.transactions FOR DELETE TO authenticated USING (true);

-- Submissions
CREATE TABLE public.submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  product_name text NOT NULL DEFAULT '',
  product_image text NOT NULL DEFAULT '',
  cost numeric NOT NULL DEFAULT 0,
  commission numeric NOT NULL DEFAULT 0,
  profit numeric NOT NULL DEFAULT 0,
  rating integer DEFAULT NULL,
  review text DEFAULT '',
  submitted_at timestamptz NOT NULL DEFAULT now(),
  "group" text NOT NULL DEFAULT '',
  is_premium boolean NOT NULL DEFAULT false
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.submissions TO authenticated;
GRANT ALL ON public.submissions TO service_role;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view all submissions" ON public.submissions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert submissions" ON public.submissions FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can delete submissions" ON public.submissions FOR DELETE TO authenticated USING (true);

-- Chat messages
CREATE TABLE public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id text NOT NULL,
  sender_id text NOT NULL,
  sender_name text NOT NULL DEFAULT '',
  text text NOT NULL DEFAULT '',
  file_url text DEFAULT '',
  file_name text DEFAULT '',
  file_type text DEFAULT '',
  timestamp timestamptz NOT NULL DEFAULT now(),
  read boolean NOT NULL DEFAULT false,
  deleted_for_all boolean NOT NULL DEFAULT false
);
GRANT SELECT, INSERT, UPDATE ON public.chat_messages TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view chat messages" ON public.chat_messages FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert chat messages" ON public.chat_messages FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update chat messages" ON public.chat_messages FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Anon users can insert chat messages" ON public.chat_messages FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Anon users can read chat messages" ON public.chat_messages FOR SELECT TO anon USING (true);

-- Upgrade targets
CREATE TABLE public.upgrade_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL UNIQUE,
  target_level text NOT NULL,
  set_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.upgrade_targets TO authenticated;
GRANT ALL ON public.upgrade_targets TO service_role;
ALTER TABLE public.upgrade_targets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can manage upgrade targets" ON public.upgrade_targets FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Upgrade requests
CREATE TABLE public.upgrade_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  current_level text NOT NULL,
  target_level text NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  requested_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.upgrade_requests TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.upgrade_requests TO authenticated;
GRANT ALL ON public.upgrade_requests TO service_role;
ALTER TABLE public.upgrade_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated can manage upgrade requests" ON public.upgrade_requests FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Anon users can read upgrade requests" ON public.upgrade_requests FOR SELECT TO anon USING (true);
CREATE POLICY "Anon users can update upgrade requests" ON public.upgrade_requests FOR UPDATE TO anon USING (true);
CREATE POLICY "Anon users can delete upgrade requests" ON public.upgrade_requests FOR DELETE TO anon USING (true);
CREATE POLICY "Anon users can insert upgrade requests" ON public.upgrade_requests FOR INSERT TO anon WITH CHECK (true);

-- Platform settings
CREATE TABLE public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE ON public.platform_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_settings TO authenticated;
GRANT ALL ON public.platform_settings TO service_role;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read platform settings" ON public.platform_settings FOR SELECT USING (true);
CREATE POLICY "Authenticated users can manage platform settings" ON public.platform_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "Anon users can insert platform settings" ON public.platform_settings FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Anon users can update platform settings" ON public.platform_settings FOR UPDATE TO anon USING (true);

-- Carousel products
CREATE TABLE public.carousel_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  level text NOT NULL DEFAULT 'normal',
  title text NOT NULL DEFAULT '',
  price numeric NOT NULL DEFAULT 0,
  image text NOT NULL DEFAULT '',
  brand text NOT NULL DEFAULT '',
  tag text NOT NULL DEFAULT '',
  rating numeric NOT NULL DEFAULT 0,
  reviews integer NOT NULL DEFAULT 0,
  likes integer NOT NULL DEFAULT 0,
  sold integer NOT NULL DEFAULT 0,
  sort_order integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.carousel_products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.carousel_products TO authenticated;
GRANT ALL ON public.carousel_products TO service_role;
ALTER TABLE public.carousel_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read carousel products" ON public.carousel_products FOR SELECT USING (true);
CREATE POLICY "Authenticated can manage carousel products" ON public.carousel_products FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Task assignments
CREATE TABLE public.task_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  user_name text NOT NULL DEFAULT '',
  membership text NOT NULL DEFAULT 'normal',
  max_submissions integer NOT NULL DEFAULT 35,
  premium_tasks integer NOT NULL DEFAULT 0,
  assigned_group text NOT NULL DEFAULT '',
  premium_product jsonb DEFAULT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_assignments TO authenticated;
GRANT ALL ON public.task_assignments TO service_role;
ALTER TABLE public.task_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view task assignments" ON public.task_assignments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert task assignments" ON public.task_assignments FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update task assignments" ON public.task_assignments FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete task assignments" ON public.task_assignments FOR DELETE TO authenticated USING (true);

-- Warehouse edits
CREATE TABLE public.warehouse_edits (
  id text PRIMARY KEY,
  level text NOT NULL,
  day integer NOT NULL,
  grp text NOT NULL,
  name text NOT NULL DEFAULT '',
  image text NOT NULL DEFAULT '',
  price numeric NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  commission numeric NOT NULL DEFAULT 0,
  is_deleted boolean NOT NULL DEFAULT false,
  is_added boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.warehouse_edits TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.warehouse_edits TO authenticated;
GRANT ALL ON public.warehouse_edits TO service_role;
ALTER TABLE public.warehouse_edits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read warehouse edits" ON public.warehouse_edits FOR SELECT TO public USING (true);

-- Pending products
CREATE TABLE public.pending_products (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  product_name TEXT NOT NULL DEFAULT '',
  product_image TEXT NOT NULL DEFAULT '',
  cost NUMERIC NOT NULL DEFAULT 0,
  commission NUMERIC NOT NULL DEFAULT 0,
  profit NUMERIC NOT NULL DEFAULT 0,
  "group" TEXT NOT NULL DEFAULT '',
  is_premium BOOLEAN NOT NULL DEFAULT false,
  product_index INTEGER NOT NULL DEFAULT 0,
  second_product JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pending_products TO authenticated;
GRANT ALL ON public.pending_products TO service_role;
ALTER TABLE public.pending_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view pending products" ON public.pending_products FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert pending products" ON public.pending_products FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can update pending products" ON public.pending_products FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Authenticated users can delete pending products" ON public.pending_products FOR DELETE TO authenticated USING (true);

-- Event claims
CREATE TABLE public.event_claims (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_type TEXT NOT NULL DEFAULT '',
  reward_amount NUMERIC NOT NULL DEFAULT 0,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_claims TO authenticated;
GRANT ALL ON public.event_claims TO service_role;
ALTER TABLE public.event_claims ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view event claims" ON public.event_claims FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert event claims" ON public.event_claims FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can delete event claims" ON public.event_claims FOR DELETE TO authenticated USING (true);
CREATE INDEX idx_event_claims_user_type ON public.event_claims (user_id, event_type);

-- Event assignments
CREATE TABLE public.event_assignments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  spin_outcome text,
  spin_count integer NOT NULL DEFAULT 1,
  win_segment_index integer,
  lose_segment_index integer,
  event_position integer,
  UNIQUE(user_id, event_type)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_assignments TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_assignments TO authenticated;
GRANT ALL ON public.event_assignments TO service_role;
ALTER TABLE public.event_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Authenticated users can view event assignments" ON public.event_assignments FOR SELECT TO authenticated USING (true);
CREATE POLICY "Authenticated users can insert event assignments" ON public.event_assignments FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Authenticated users can delete event assignments" ON public.event_assignments FOR DELETE TO authenticated USING (true);
CREATE POLICY "Anon users can insert event assignments" ON public.event_assignments FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY "Anon users can delete event assignments" ON public.event_assignments FOR DELETE TO anon USING (true);
CREATE POLICY "Anon users can view event assignments" ON public.event_assignments FOR SELECT TO anon USING (true);

-- Testimonial media
CREATE TABLE public.testimonial_media (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  slot_key TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('logo', 'avatar')),
  url TEXT NOT NULL,
  storage_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (slot_key, kind)
);
GRANT SELECT ON public.testimonial_media TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.testimonial_media TO authenticated;
GRANT ALL ON public.testimonial_media TO service_role;
ALTER TABLE public.testimonial_media ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = _user_id AND role = 'admin'
  );
$$;

CREATE POLICY "Anyone can view testimonial media" ON public.testimonial_media FOR SELECT USING (true);
CREATE POLICY "Admins can insert testimonial media" ON public.testimonial_media FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins can update testimonial media" ON public.testimonial_media FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins can delete testimonial media" ON public.testimonial_media FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

CREATE TRIGGER update_testimonial_media_updated_at
  BEFORE UPDATE ON public.testimonial_media
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Admins can manage warehouse edits"
ON public.warehouse_edits
FOR ALL
TO authenticated
USING (public.is_admin(auth.uid()))
WITH CHECK (public.is_admin(auth.uid()));

-- Page content
CREATE TABLE public.page_content (
  page TEXT PRIMARY KEY,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT ON public.page_content TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.page_content TO authenticated;
GRANT ALL ON public.page_content TO service_role;
ALTER TABLE public.page_content ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read page content" ON public.page_content FOR SELECT USING (true);
CREATE POLICY "Admins can insert page content" ON public.page_content FOR INSERT TO authenticated WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins can update page content" ON public.page_content FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "Admins can delete page content" ON public.page_content FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));
CREATE TRIGGER update_page_content_updated_at
  BEFORE UPDATE ON public.page_content
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Login resolver used by the sign-in flow
CREATE OR REPLACE FUNCTION public.resolve_login_profile(_identifier text)
RETURNS TABLE (
  user_id uuid,
  name text,
  username text,
  email text,
  role text,
  membership text,
  joined_at timestamptz,
  avatar_url text,
  status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.user_id,
    p.name,
    p.username,
    p.email,
    p.role,
    p.membership,
    p.joined_at,
    p.avatar_url,
    p.status
  FROM public.profiles p
  WHERE lower(p.email) = lower(trim(_identifier))
     OR lower(p.username) = lower(trim(_identifier))
  ORDER BY p.created_at ASC
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.resolve_login_profile(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.resolve_login_profile(text) FROM anon;
REVOKE ALL ON FUNCTION public.resolve_login_profile(text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_login_profile(text) TO service_role;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles (email);
CREATE INDEX IF NOT EXISTS idx_profiles_lower_email ON public.profiles (lower(email));
CREATE INDEX IF NOT EXISTS idx_profiles_lower_username ON public.profiles (lower(username));
CREATE INDEX IF NOT EXISTS idx_profiles_role_status ON public.profiles (role, status);
CREATE INDEX IF NOT EXISTS idx_chat_messages_timestamp ON public.chat_messages (timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation_timestamp ON public.chat_messages (conversation_id, timestamp ASC);
CREATE INDEX IF NOT EXISTS idx_chat_messages_conversation_unread ON public.chat_messages (conversation_id, read, sender_id) WHERE deleted_for_all = false;
CREATE INDEX IF NOT EXISTS idx_chat_messages_incoming_latest ON public.chat_messages (sender_id, deleted_for_all, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_user_id ON public.submissions (user_id);
CREATE INDEX IF NOT EXISTS idx_submissions_user_submitted_at ON public.submissions (user_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS idx_submissions_user_group ON public.submissions (user_id, "group");
CREATE INDEX IF NOT EXISTS idx_task_assignments_user_updated_at ON public.task_assignments (user_id, updated_at DESC);

-- Storage object policies
CREATE POLICY "Anyone can view avatars" ON storage.objects FOR SELECT USING (bucket_id = 'avatars');
CREATE POLICY "Authenticated users can upload avatars" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'avatars');
CREATE POLICY "Authenticated users can update avatars" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'avatars');
CREATE POLICY "Authenticated users can delete avatars" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'avatars');

CREATE POLICY "Anyone can view platform assets" ON storage.objects FOR SELECT USING (bucket_id = 'platform-assets');
CREATE POLICY "Authenticated users can upload platform assets" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'platform-assets');
CREATE POLICY "Authenticated users can update platform assets" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'platform-assets');
CREATE POLICY "Authenticated users can delete platform assets" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'platform-assets');

CREATE POLICY "Anyone can view certificates" ON storage.objects FOR SELECT USING (bucket_id = 'certificates');
CREATE POLICY "Public can upload certificates" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'certificates');
CREATE POLICY "Public can update certificates" ON storage.objects FOR UPDATE USING (bucket_id = 'certificates');
CREATE POLICY "Public can delete certificates" ON storage.objects FOR DELETE USING (bucket_id = 'certificates');

-- Realtime publications
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.submissions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.upgrade_targets;
ALTER PUBLICATION supabase_realtime ADD TABLE public.upgrade_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.platform_settings;
ALTER PUBLICATION supabase_realtime ADD TABLE public.task_assignments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.pending_products;
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_assignments;