import { useState, useEffect, useRef } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Send, Paperclip, Check, CheckCheck, FileText, X, MessageCircle } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import {
  getConversationMessages,
  sendMessage,
  markMessagesAsRead,
  fileToBase64,
  loadChatMessages,
  ChatMessage,
} from '@/lib/chatStore';
import { supabase } from '@/integrations/supabase/client';
import { loadWhatsAppNumber, loadTelegramUsername } from '@/lib/userStore';
import { subscribePlatformSetting } from '@/lib/contentStore';

interface SupportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function SupportModal({ open, onOpenChange }: SupportModalProps) {
  const { user } = useAuth();
  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestNameInput, setGuestNameInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [whatsapp, setWhatsapp] = useState('');
  const [telegramUser, setTelegramUser] = useState('');

  useEffect(() => {
    if (!open) return;
    let active = true;
    const unsubscribe = [
      subscribePlatformSetting<string>('whatsapp_number', value => {
        if (typeof value === 'string') setWhatsapp(value.replace(/^"(.*)"$/, '$1'));
      }),
      subscribePlatformSetting<string>('telegram_username', value => {
        if (typeof value === 'string') setTelegramUser(value.replace(/^"(.*)"$/, '$1'));
      }),
    ];
    Promise.all([loadWhatsAppNumber(), loadTelegramUsername()])
      .then(([number, username]) => {
        if (active) {
          setWhatsapp(number);
          setTelegramUser(username);
        }
      })
      .catch(error => console.error('Failed to load support contact settings:', error));
    return () => {
      active = false;
      unsubscribe.forEach(unsubscribeSetting => unsubscribeSetting());
    };
  }, [open]);

  // For guests, generate a stable session ID
  const [guestId] = useState(() => {
    if (user?.id) return '';
    const stored = sessionStorage.getItem('guest_chat_id');
    if (stored) return stored;
    const id = 'guest_' + Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem('guest_chat_id', id);
    return id;
  });

  const userId = user?.id || guestId;
  const userName = user?.name || guestName || 'Guest User';
  const isGuest = !user;

  // Load messages + realtime subscription
  useEffect(() => {
    if (!chatOpen || !userId) return;
    const load = async () => {
      await loadChatMessages();
      await markMessagesAsRead(userId, userId);
      setMessages(getConversationMessages(userId));
    };
    load();

    const channel = supabase
      .channel('user-chat-' + userId)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `conversation_id=eq.${userId}` },
        async () => {
          await loadChatMessages();
          await markMessagesAsRead(userId, userId);
          setMessages(getConversationMessages(userId));
        }
      )
      .subscribe();

    const interval = setInterval(load, 10000);
    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [chatOpen, userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    if (!text.trim() || !userId) return;
    await sendMessage({
      conversationId: userId,
      senderId: userId,
      senderName: userName,
      text: text.trim(),
    });
    setText('');
    setMessages(getConversationMessages(userId));
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !userId) return;
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf';
    if (!isImage && !isPdf) return;
    const base64 = await fileToBase64(file);
    await sendMessage({
      conversationId: userId,
      senderId: userId,
      senderName: userName,
      text: '',
      fileUrl: base64,
      fileName: file.name,
      fileType: isImage ? 'image' : 'pdf',
    });
    setMessages(getConversationMessages(userId));
    e.target.value = '';
  };

  const formatTime = (ts: string) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (ts: string) => {
    const d = new Date(ts);
    const today = new Date();
    if (d.toDateString() === today.toDateString()) return 'Today';
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return d.toLocaleDateString();
  };

  // Guest name prompt
  if (chatOpen && isGuest && !guestName) {
    return (
      <Dialog open={open} onOpenChange={(v) => { if (!v) { setChatOpen(false); } onOpenChange(v); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Enter your name</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              placeholder="Your name..."
              value={guestNameInput}
              onChange={e => setGuestNameInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && guestNameInput.trim()) setGuestName(guestNameInput.trim()); }}
            />
            <Button className="w-full" disabled={!guestNameInput.trim()} onClick={() => setGuestName(guestNameInput.trim())}>
              Start Chat
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  if (chatOpen) {
    return (
      <Dialog open={open} onOpenChange={(v) => { if (!v) { setChatOpen(false); } onOpenChange(v); }}>
        <DialogContent className="sm:max-w-md h-[70vh] flex flex-col p-0 gap-0">
          <div className="flex items-center gap-3 p-4 border-b">
            <Button variant="ghost" size="icon" onClick={() => setChatOpen(false)}>
              <X className="h-4 w-4" />
            </Button>
            <div>
              <p className="font-semibold text-sm">Support Chat {isGuest && <span className="text-xs text-muted-foreground">(Guest)</span>}</p>
              <p className="text-xs text-muted-foreground">We typically reply instantly</p>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <p className="text-center text-sm text-muted-foreground py-8">
                Send a message to start chatting with support
              </p>
            )}
            {messages.map((msg, i) => {
              const isMe = msg.senderId === userId;
              const showDate = i === 0 || formatDate(messages[i - 1].timestamp) !== formatDate(msg.timestamp);
              return (
                <div key={msg.id}>
                  {showDate && (
                    <div className="text-center my-2">
                      <span className="text-xs bg-muted text-muted-foreground px-3 py-1 rounded-full">
                        {formatDate(msg.timestamp)}
                      </span>
                    </div>
                  )}
                  <div className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[75%] rounded-2xl px-4 py-2 ${isMe ? 'bg-primary text-primary-foreground rounded-br-md' : 'bg-muted text-foreground rounded-bl-md'}`}>
                      {!isMe && <p className="text-xs font-semibold mb-1 opacity-70">{msg.senderName}</p>}
                      {msg.fileUrl && msg.fileType === 'image' && (
                        <img src={msg.fileUrl} alt={msg.fileName} className="max-w-full rounded-lg mb-1 max-h-48 object-cover" />
                      )}
                      {msg.fileUrl && msg.fileType === 'pdf' && (
                        <a href={msg.fileUrl} download={msg.fileName} className={`flex items-center gap-2 mb-1 text-xs underline ${isMe ? 'text-primary-foreground/80' : 'text-primary'}`}>
                          <FileText className="h-4 w-4" />{msg.fileName}
                        </a>
                      )}
                      {msg.text && <p className="text-sm break-words">{msg.text}</p>}
                      <div className={`flex items-center gap-1 mt-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                        <span className={`text-[10px] ${isMe ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>{formatTime(msg.timestamp)}</span>
                        {isMe && (msg.read ? <CheckCheck className="h-3 w-3 text-blue-300" /> : <Check className="h-3 w-3 text-primary-foreground/50" />)}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
          <div className="border-t p-3 flex items-center gap-2">
            <input ref={fileRef} type="file" accept="image/*,.pdf" className="hidden" onChange={handleFile} />
            <Button variant="ghost" size="icon" onClick={() => fileRef.current?.click()}>
              <Paperclip className="h-4 w-4" />
            </Button>
            <Input value={text} onChange={e => setText(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleSend()} placeholder="Type a message..." className="flex-1" />
            <Button size="icon" onClick={handleSend} disabled={!text.trim()}>
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-center text-lg font-bold">Support Services</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3 mt-2">
          <button onClick={() => setChatOpen(true)} className="flex items-center gap-4 rounded-xl border-2 border-primary/20 bg-card p-4 hover:border-primary/50 hover:bg-accent/30 transition-all cursor-pointer">
            <div className="flex items-center justify-center h-10 w-10 rounded-full bg-primary/10">
              <MessageCircle className="h-5 w-5 text-primary" />
            </div>
            <div className="text-left">
              <p className="font-semibold text-foreground text-sm">Live Chat</p>
              <p className="text-muted-foreground text-xs">Chat with our support team</p>
            </div>
          </button>
          {whatsapp && (
            <button onClick={() => window.open(`https://wa.me/${whatsapp.replace(/\D/g, '')}`, '_blank')} className="flex items-center gap-4 rounded-xl border-2 border-green-500/20 bg-card p-4 hover:border-green-500/50 hover:bg-green-50/30 transition-all cursor-pointer">
              <div className="flex items-center justify-center h-10 w-10 rounded-full bg-green-500/10">
                <svg className="h-5 w-5 text-green-600" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                </svg>
              </div>
              <div className="text-left">
                <p className="font-semibold text-foreground text-sm">WhatsApp</p>
                <p className="text-muted-foreground text-xs">Contact us on WhatsApp</p>
              </div>
            </button>
          )}
          {telegramUser && (
            <button onClick={() => window.open(`https://t.me/${telegramUser}`, '_blank')} className="flex items-center gap-4 rounded-xl border-2 border-blue-400/20 bg-card p-4 hover:border-blue-400/50 hover:bg-blue-50/30 dark:hover:bg-blue-900/20 transition-all cursor-pointer">
              <div className="flex items-center justify-center h-10 w-10 rounded-full bg-blue-400/10">
                <svg className="h-5 w-5 text-blue-500" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z" />
                </svg>
              </div>
              <div className="text-left">
                <p className="font-semibold text-foreground text-sm">Telegram</p>
                <p className="text-muted-foreground text-xs">Contact us on Telegram</p>
              </div>
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
