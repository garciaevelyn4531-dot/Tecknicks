const isAdminRole = (role: unknown): boolean => role === 'admin' || role === 'super_admin';
const SUPER_ADMIN_EMAIL = 'admin@tecknick.org';

export async function getAdminRequestUserId(req: Request, supabaseAdmin: any): Promise<string | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  try {
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) return null;

    const userId = data.user.id;
    const isSuperAdminEmail = data.user.email?.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
    const [profileResult, rolesResult] = await Promise.all([
      supabaseAdmin.from('profiles').select('role').eq('user_id', userId).maybeSingle(),
      supabaseAdmin.from('user_roles').select('role').eq('user_id', userId).in('role', ['admin', 'super_admin']),
    ]);

    if (profileResult.error) console.error('Admin profile role lookup failed:', profileResult.error);
    if (rolesResult.error) console.error('Admin user role lookup failed:', rolesResult.error);

    const hasAdminRole = isAdminRole(profileResult.data?.role)
      || (rolesResult.data ?? []).some((role: { role: string }) => isAdminRole(role.role));
    return hasAdminRole || isSuperAdminEmail ? userId : null;
  } catch (error) {
    console.error('Admin authorization lookup failed:', error);
    return null;
  }
}

export async function isAdminRequest(req: Request, supabaseAdmin: any): Promise<boolean> {
  return (await getAdminRequestUserId(req, supabaseAdmin)) !== null;
}
