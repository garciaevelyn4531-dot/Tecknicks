import { supabase } from '@/integrations/supabase/client';

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  fileUrl?: string;
  fileName?: string;
  fileType?: string;
  timestamp: string;
  read: boolean;
  deletedForAll?: boolean;
}

function mapRow(row: any): ChatMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    senderName: row.sender_name,
    text: row.text,
    fileUrl: row.file_url || undefined,
    fileName: row.file_name || undefined,
    fileType: row.file_type || undefined,
    timestamp: row.timestamp,
    read: row.read,
    deletedForAll: row.deleted_for_all,
  };
}

// In-memory cache
let _cache: ChatMessage[] = [];
let _loaded = false;
const CHAT_STORAGE_KEY = 'dm_chat_messages';

function readLocalMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

function writeLocalMessages(messages: ChatMessage[]) {
  try { localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages)); } catch {}
}

export async function loadChatMessages(): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('chat_messages')
    .select('*')
    .order('timestamp', { ascending: true });
  if (error) {
    _cache = readLocalMessages();
    _loaded = true;
    return _cache;
  }
  _cache = (data || []).map(mapRow);
  _loaded = true;
  return _cache;
}

export function getChatMessages(): ChatMessage[] {
  if (!_loaded) loadChatMessages();
  return _cache;
}

export function saveChatMessages(_msgs: ChatMessage[]): void {
  // No-op
}

export async function sendMessage(msg: Omit<ChatMessage, 'id' | 'timestamp' | 'read' | 'deletedForAll'>): Promise<ChatMessage | null> {
  const { data, error } = await supabase
    .from('chat_messages')
    .insert({
      conversation_id: msg.conversationId,
      sender_id: msg.senderId,
      sender_name: msg.senderName,
      text: msg.text,
      file_url: msg.fileUrl || '',
      file_name: msg.fileName || '',
      file_type: msg.fileType || '',
    })
    .select()
    .single();
  if (error) {
    const mapped: ChatMessage = {
      ...msg,
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      read: false,
      deletedForAll: false,
    };
    _cache.push(mapped);
    writeLocalMessages(_cache);
    return mapped;
  }
  const mapped = mapRow(data);
  _cache.push(mapped);
  writeLocalMessages(_cache);
  return mapped;
}

export function getConversationMessages(conversationId: string): ChatMessage[] {
  return getChatMessages().filter(m => m.conversationId === conversationId && !m.deletedForAll);
}

export async function markMessagesAsRead(conversationId: string, readerId: string): Promise<void> {
  await supabase
    .from('chat_messages')
    .update({ read: true })
    .eq('conversation_id', conversationId)
    .neq('sender_id', readerId)
    .eq('read', false);
  // Update cache
  _cache.forEach(m => {
    if (m.conversationId === conversationId && m.senderId !== readerId && !m.read) {
      m.read = true;
    }
  });
}

export async function deleteMessageForAll(messageId: string): Promise<void> {
  await supabase.from('chat_messages').update({ deleted_for_all: true }).eq('id', messageId);
  const idx = _cache.findIndex(m => m.id === messageId);
  if (idx !== -1) _cache[idx].deletedForAll = true;
}

export async function deleteConversation(conversationId: string): Promise<void> {
  await supabase.from('chat_messages').update({ deleted_for_all: true }).eq('conversation_id', conversationId);
  _cache.forEach(m => { if (m.conversationId === conversationId) m.deletedForAll = true; });
}

export function getConversationList(): { userId: string; userName: string; lastMessage: string; lastTime: string; unreadCount: number }[] {
  const msgs = getChatMessages().filter(m => !m.deletedForAll);
  const convMap = new Map<string, { userId: string; userName: string; lastMessage: string; lastTime: string; unreadCount: number }>();

  msgs.forEach(m => {
    const existing = convMap.get(m.conversationId);
    const isFromUser = m.senderId !== 'admin';

    if (!existing || new Date(m.timestamp) > new Date(existing.lastTime)) {
      convMap.set(m.conversationId, {
        userId: m.conversationId,
        userName: existing?.userName || (isFromUser ? m.senderName : 'User'),
        lastMessage: m.text || (m.fileName ? `📎 ${m.fileName}` : ''),
        lastTime: m.timestamp,
        unreadCount: (existing?.unreadCount || 0) + (!m.read && isFromUser ? 1 : 0),
      });
    } else {
      if (!m.read && isFromUser) {
        existing.unreadCount += 1;
      }
    }
    if (isFromUser && convMap.has(m.conversationId)) {
      convMap.get(m.conversationId)!.userName = m.senderName;
    }
  });

  return Array.from(convMap.values()).sort((a, b) => new Date(b.lastTime).getTime() - new Date(a.lastTime).getTime());
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export { loadChatMessages as refreshChatMessages };
