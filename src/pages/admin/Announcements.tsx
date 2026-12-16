import { useState, useEffect, useCallback } from 'react';
import { ArrowLeft, Plus, Trash2, Pencil, Save, X, Megaphone, Bell, Star, RefreshCw, MonitorSmartphone, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

type ContentType = 'announcement' | 'notification' | 'review' | 'update';

export interface ContentItem {
  id: string;
  type: ContentType;
  title: string;
  message: string;
  date: string;
  active: boolean;
  expiresAt?: string | null;
  popup?: boolean;
  /** 'all' or array of user_id strings */
  targetAudience?: 'all' | string[];
}

const DB_KEY = 'admin_content_items';
const STORAGE_KEY = 'dm_admin_content';

const typeConfig: Record<ContentType, { label: string; icon: typeof Megaphone; color: string }> = {
  announcement: { label: 'Announcements', icon: Megaphone, color: 'bg-primary/10 text-primary' },
  notification: { label: 'Notifications', icon: Bell, color: 'bg-destructive/10 text-destructive' },
  review: { label: 'Reviews', icon: Star, color: 'bg-amber-500/10 text-amber-600' },
  update: { label: 'Updates', icon: RefreshCw, color: 'bg-emerald-500/10 text-emerald-600' },
};

const defaultItems: ContentItem[] = [
  { id: '1', type: 'announcement', title: 'Priority Review', message: '🎉 Diamond members now get priority review!', date: '2026-03-27', active: true },
  { id: '2', type: 'announcement', title: 'Maintenance', message: '📢 System maintenance scheduled for April 2nd, 2026.', date: '2026-03-27', active: true },
  { id: '3', type: 'announcement', title: 'Fast Approvals', message: '🚀 Submit your products early to get faster approvals!', date: '2026-03-27', active: true },
  { id: '4', type: 'notification', title: 'Scheduled Maintenance', message: 'System maintenance is scheduled for April 2nd, 2026. Expect brief downtime between 2:00–4:00 AM UTC.', date: '2026-03-25', active: true },
  { id: '5', type: 'notification', title: 'Product Approved', message: 'Your submission "SEO Booster Tool" has been approved and is now live.', date: '2026-03-20', active: true },
  { id: '6', type: 'review', title: 'Platform Review', message: 'Great platform with excellent support! Highly recommended for all sellers.', date: '2026-03-24', active: true },
  { id: '7', type: 'update', title: 'New Categories', message: 'We\'ve added AI Tools and Automation categories for product submissions.', date: '2026-03-22', active: true },
];

/** Load content items from the database, falling back to localStorage then defaults */
export async function loadItemsFromDB(): Promise<ContentItem[]> {
  try {
    const { data } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', DB_KEY)
      .maybeSingle();
    if (data?.value) {
      const parsed = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Also cache to localStorage
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        return parsed;
      }
    }
  } catch {
    // fall through
  }
  // Fallback to localStorage
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return defaultItems;
}

/** Synchronous fallback for cases where we need items immediately (cache) */
export function loadItems(): ContentItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : defaultItems;
  } catch { return defaultItems; }
}

/** Check if a content item is visible to a specific user */
export function isVisibleToUser(item: ContentItem, userId: string): boolean {
  if (!item.targetAudience || item.targetAudience === 'all') return true;
  if (Array.isArray(item.targetAudience)) return item.targetAudience.includes(userId);
  return true;
}

async function saveItemsToDB(items: ContentItem[]) {
  // Save to localStorage as cache
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  // Save to database
  await supabase.from('platform_settings').upsert(
    { key: DB_KEY, value: JSON.stringify(items), updated_at: new Date().toISOString() },
    { onConflict: 'key' }
  );
}

function isExpired(expiresAt?: string | null) {
  if (!expiresAt) return false;
  const expiry = new Date(expiresAt);
  expiry.setHours(23, 59, 59, 999);
  return expiry.getTime() < Date.now();
}

interface UserOption {
  user_id: string;
  name: string;
  username: string;
}

export default function Announcements() {
  const navigate = useNavigate();
  const [items, setItems] = useState<ContentItem[]>([]);
  const [activeTab, setActiveTab] = useState<ContentType>('announcement');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ContentItem | null>(null);
  const [form, setForm] = useState({ title: '', message: '', type: 'announcement' as ContentType, expiresAt: '', popup: false, audienceMode: 'all' as 'all' | 'select', selectedUsers: [] as string[] });
  const [allUsers, setAllUsers] = useState<UserOption[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [loaded, setLoaded] = useState(false);

  // Load from DB on mount
  useEffect(() => {
    loadItemsFromDB().then(data => {
      setItems(data);
      setLoaded(true);
    });
  }, []);

  // Save to DB whenever items change (after initial load)
  useEffect(() => {
    if (!loaded) return;
    saveItemsToDB(items);
  }, [items, loaded]);

  // Load users when dialog opens
  useEffect(() => {
    if (!dialogOpen) return;
    supabase.from('profiles').select('user_id, name, username').eq('role', 'user').then(({ data }) => {
      if (data) setAllUsers(data.map(u => ({ user_id: u.user_id, name: u.name, username: u.username })));
    });
  }, [dialogOpen]);

  const filtered = items.filter(i => i.type === activeTab);

  const filteredUsers = allUsers.filter(u =>
    !userSearch || u.name.toLowerCase().includes(userSearch.toLowerCase()) || u.username.toLowerCase().includes(userSearch.toLowerCase())
  );

  const openCreate = () => {
    setEditingItem(null);
    setForm({ title: '', message: '', type: activeTab, expiresAt: '', popup: false, audienceMode: 'all', selectedUsers: [] });
    setUserSearch('');
    setDialogOpen(true);
  };

  const openEdit = (item: ContentItem) => {
    setEditingItem(item);
    const isSelectMode = Array.isArray(item.targetAudience);
    setForm({
      title: item.title,
      message: item.message,
      type: item.type,
      expiresAt: item.expiresAt ?? '',
      popup: item.popup ?? false,
      audienceMode: isSelectMode ? 'select' : 'all',
      selectedUsers: isSelectMode ? (item.targetAudience as string[]) : [],
    });
    setUserSearch('');
    setDialogOpen(true);
  };

  const toggleUserSelection = (userId: string) => {
    setForm(f => ({
      ...f,
      selectedUsers: f.selectedUsers.includes(userId)
        ? f.selectedUsers.filter(id => id !== userId)
        : [...f.selectedUsers, userId],
    }));
  };

  const handleSave = () => {
    if (!form.title.trim() || !form.message.trim()) { toast.error('Title and message are required'); return; }
    if (form.audienceMode === 'select' && form.selectedUsers.length === 0) { toast.error('Please select at least one user'); return; }
    const expiresAt = form.type === 'notification' && form.expiresAt ? form.expiresAt : null;
    const targetAudience: 'all' | string[] = form.audienceMode === 'all' ? 'all' : form.selectedUsers;

    if (editingItem) {
      setItems(prev => prev.map(i => i.id === editingItem.id ? { ...i, title: form.title, message: form.message, type: form.type, expiresAt, popup: form.popup, targetAudience } : i));
      toast.success('Item updated');
    } else {
      const newItem: ContentItem = { id: Date.now().toString(), type: form.type, title: form.title, message: form.message, date: new Date().toISOString().split('T')[0], active: true, expiresAt, popup: form.popup, targetAudience };
      setItems(prev => [...prev, newItem]);
      toast.success('Item created');
    }
    setDialogOpen(false);
  };

  const handleDelete = (id: string) => {
    setItems(prev => prev.filter(i => i.id !== id));
    toast.success('Item deleted');
  };

  const toggleActive = (id: string) => {
    setItems(prev => prev.map(i => i.id === id ? { ...i, active: !i.active } : i));
  };

  const getAudienceLabel = (item: ContentItem) => {
    if (!item.targetAudience || item.targetAudience === 'all') return null;
    if (Array.isArray(item.targetAudience)) return `${item.targetAudience.length} user${item.targetAudience.length !== 1 ? 's' : ''}`;
    return null;
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="font-display text-xl font-bold">Content Management</h1>
      </div>
      <p className="text-sm text-muted-foreground">Create and manage announcements, notifications, reviews, and updates shown to users.</p>

      <Tabs value={activeTab} onValueChange={v => setActiveTab(v as ContentType)}>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <TabsList>
            {(Object.keys(typeConfig) as ContentType[]).map(key => {
              const cfg = typeConfig[key];
              const count = items.filter(i => i.type === key).length;
              return (
                <TabsTrigger key={key} value={key} className="gap-1.5">
                  <cfg.icon className="h-3.5 w-3.5" />
                  {cfg.label}
                  <Badge variant="secondary" className="ml-1 text-[10px] h-4 px-1.5">{count}</Badge>
                </TabsTrigger>
              );
            })}
          </TabsList>
          <Button size="sm" onClick={openCreate}><Plus className="h-4 w-4 mr-1" />Create</Button>
        </div>

        {(Object.keys(typeConfig) as ContentType[]).map(key => (
          <TabsContent key={key} value={key} className="space-y-2 mt-4">
            {filtered.length === 0 && <p className="text-sm text-muted-foreground text-center py-8">No {typeConfig[key].label.toLowerCase()} yet.</p>}
            {filtered.map(item => {
              const cfg = typeConfig[item.type];
              const audienceLabel = getAudienceLabel(item);
              return (
                <div key={item.id} className={`rounded-xl border bg-card p-4 flex items-start justify-between gap-3 transition-opacity ${!item.active ? 'opacity-50' : ''}`}>
                  <div className="flex gap-3 flex-1 min-w-0">
                    <div className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${cfg.color}`}>
                      <cfg.icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold truncate">{item.title}</p>
                        {!item.active && <Badge variant="outline" className="text-[10px]">Inactive</Badge>}
                        {item.popup && <Badge className="text-[10px] bg-primary/20 text-primary border-0"><MonitorSmartphone className="h-3 w-3 mr-0.5" />Popup</Badge>}
                        {audienceLabel && <Badge variant="outline" className="text-[10px]"><Users className="h-3 w-3 mr-0.5" />{audienceLabel}</Badge>}
                      </div>
                      <p className="text-sm text-muted-foreground mt-0.5">{item.message}</p>
                      <p className="text-[11px] text-muted-foreground/60 mt-1">{item.date}</p>
                      {item.type === 'notification' && item.expiresAt && (
                        <p className="text-[11px] text-muted-foreground/60 mt-1">
                          Expires: {item.expiresAt}
                          {isExpired(item.expiresAt) ? ' • Expired' : ''}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => toggleActive(item.id)} title={item.active ? 'Deactivate' : 'Activate'}>
                      <span className={`w-2 h-2 rounded-full ${item.active ? 'bg-emerald-500' : 'bg-muted-foreground/40'}`} />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(item)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleDelete(item.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-destructive" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </TabsContent>
        ))}
      </Tabs>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Edit' : 'Create'} Content</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v as ContentType }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(typeConfig) as ContentType[]).map(k => (
                  <SelectItem key={k} value={k}>{typeConfig[k].label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input placeholder="Title" value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} />
            <Textarea placeholder="Message" value={form.message} onChange={e => setForm(f => ({ ...f, message: e.target.value }))} rows={3} />
            {form.type === 'notification' && (
              <Input
                type="date"
                value={form.expiresAt}
                onChange={e => setForm(f => ({ ...f, expiresAt: e.target.value }))}
              />
            )}
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="space-y-0.5">
                <Label className="text-sm font-medium flex items-center gap-1.5">
                  <MonitorSmartphone className="h-4 w-4" />
                  Show as Popup
                </Label>
                <p className="text-xs text-muted-foreground">Display as a popup dialog when users login</p>
              </div>
              <Switch checked={form.popup} onCheckedChange={v => setForm(f => ({ ...f, popup: v }))} />
            </div>

            {/* Target Audience */}
            <div className="rounded-lg border p-3 space-y-2">
              <Label className="text-sm font-medium flex items-center gap-1.5">
                <Users className="h-4 w-4" />
                Target Audience
              </Label>
              <Select value={form.audienceMode} onValueChange={v => setForm(f => ({ ...f, audienceMode: v as 'all' | 'select', selectedUsers: v === 'all' ? [] : f.selectedUsers }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Users</SelectItem>
                  <SelectItem value="select">Select Specific Users</SelectItem>
                </SelectContent>
              </Select>

              {form.audienceMode === 'select' && (
                <div className="space-y-2">
                  <Input
                    placeholder="Search users..."
                    value={userSearch}
                    onChange={e => setUserSearch(e.target.value)}
                    className="h-8 text-sm"
                  />
                  {form.selectedUsers.length > 0 && (
                    <p className="text-xs text-muted-foreground">{form.selectedUsers.length} user{form.selectedUsers.length !== 1 ? 's' : ''} selected</p>
                  )}
                  <ScrollArea className="h-40 rounded-md border">
                    <div className="p-2 space-y-1">
                      {filteredUsers.length === 0 && <p className="text-xs text-muted-foreground text-center py-4">No users found</p>}
                      {filteredUsers.map(u => (
                        <label
                          key={u.user_id}
                          className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-accent cursor-pointer"
                        >
                          <Checkbox
                            checked={form.selectedUsers.includes(u.user_id)}
                            onCheckedChange={() => toggleUserSelection(u.user_id)}
                          />
                          <span className="text-sm">{u.name}</span>
                          <span className="text-xs text-muted-foreground ml-auto">@{u.username}</span>
                        </label>
                      ))}
                    </div>
                  </ScrollArea>
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave}><Save className="h-4 w-4 mr-1" />{editingItem ? 'Update' : 'Create'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
