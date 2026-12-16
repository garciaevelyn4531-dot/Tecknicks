import { ArrowLeft, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { Switch } from '@/components/ui/switch';
import { useState } from 'react';
import { toast } from 'sonner';

export default function TaskExpiry() {
  const navigate = useNavigate();
  const [autoReassign, setAutoReassign] = useState(true);

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="font-display text-xl font-bold">Task Expiry</h1>
      </div>
      <p className="text-sm text-muted-foreground">Configure auto-reassignment of expired tasks.</p>
      <div className="rounded-xl border bg-card p-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">Auto-reassign expired tasks</p>
          <p className="text-xs text-muted-foreground">Automatically reassign tasks that are not completed within 24 hours</p>
        </div>
        <Switch checked={autoReassign} onCheckedChange={(v) => { setAutoReassign(v); toast.success(v ? 'Auto-reassignment enabled' : 'Auto-reassignment disabled'); }} />
      </div>
    </div>
  );
}
