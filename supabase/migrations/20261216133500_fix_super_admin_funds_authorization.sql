CREATE OR REPLACE FUNCTION private.is_admin(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role::text IN ('admin', 'super_admin')
  ) OR EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = _user_id
      AND role::text IN ('admin', 'super_admin')
  ) OR EXISTS (
    SELECT 1
    FROM auth.users
    WHERE id = _user_id
      AND lower(email) = 'admin@tecknick.org'
  )
$$;
REVOKE ALL ON FUNCTION private.is_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_adjust_funds_as(
  _caller_user_id uuid,
  _target_user_id uuid,
  _amount numeric,
  _mode text
)
RETURNS TABLE(balance numeric, on_hold_balance numeric, today_earnings numeric, negative_cleared boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  current_profile public.profiles%ROWTYPE;
  current_today numeric;
  signed_amount numeric;
BEGIN
  IF NOT private.is_admin(_caller_user_id) THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;
  IF _amount <= 0 OR _mode NOT IN ('add', 'deduct', 'add_onhold', 'deduct_onhold', 'add_today', 'deduct_today', 'clear_onhold') THEN
    RAISE EXCEPTION 'Invalid adjustment';
  END IF;

  SELECT * INTO current_profile
  FROM public.profiles
  WHERE user_id = _target_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;

  SELECT COALESCE(SUM(s.profit), 0)
  INTO current_today
  FROM public.submissions s
  WHERE s.user_id = _target_user_id::text
    AND s.submitted_at >= date_trunc('day', now());

  IF _mode = 'add' THEN
    UPDATE public.profiles
    SET balance = current_profile.balance + _amount
    WHERE user_id = _target_user_id;
  ELSIF _mode = 'deduct' THEN
    UPDATE public.profiles
    SET balance = current_profile.balance - _amount,
        negative_cleared = CASE
          WHEN current_profile.balance - _amount < 0 THEN false
          ELSE current_profile.negative_cleared
        END
    WHERE user_id = _target_user_id;
  ELSIF _mode = 'add_onhold' THEN
    UPDATE public.profiles
    SET on_hold_balance = current_profile.on_hold_balance + _amount
    WHERE user_id = _target_user_id;
  ELSIF _mode = 'deduct_onhold' THEN
    IF _amount > current_profile.on_hold_balance THEN
      RAISE EXCEPTION 'Insufficient on-hold balance';
    END IF;
    UPDATE public.profiles
    SET on_hold_balance = current_profile.on_hold_balance - _amount
    WHERE user_id = _target_user_id;
  ELSIF _mode = 'clear_onhold' THEN
    UPDATE public.profiles
    SET balance = current_profile.balance + current_profile.on_hold_balance,
        on_hold_balance = 0
    WHERE user_id = _target_user_id;
  ELSE
    IF _mode = 'deduct_today' AND _amount > current_today THEN
      RAISE EXCEPTION 'Insufficient today earnings';
    END IF;
    signed_amount := CASE WHEN _mode = 'add_today' THEN _amount ELSE -_amount END;
    INSERT INTO public.submissions (
      user_id, product_name, product_image, cost, commission, profit, "group", is_premium, submitted_at
    )
    VALUES (
      _target_user_id::text,
      CASE WHEN signed_amount > 0 THEN 'Admin Earnings Adjustment' ELSE 'Admin Earnings Deduction' END,
      '',
      0,
      0,
      signed_amount,
      'admin_adjustment',
      false,
      now()
    );
  END IF;

  RETURN QUERY
  SELECT p.balance,
         p.on_hold_balance,
         COALESCE((
           SELECT SUM(s.profit)
           FROM public.submissions s
           WHERE s.user_id = _target_user_id::text
             AND s.submitted_at >= date_trunc('day', now())
         ), 0),
         p.negative_cleared
  FROM public.profiles p
  WHERE p.user_id = _target_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_adjust_funds_as(uuid, uuid, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_funds_as(uuid, uuid, numeric, text) TO service_role;
