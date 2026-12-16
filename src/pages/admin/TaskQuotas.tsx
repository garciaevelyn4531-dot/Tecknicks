import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { MEMBERSHIP_LABELS, MEMBERSHIP_LIMITS, type MembershipLevel } from '@/types/membership';

export default function TaskQuotas() {
  const navigate = useNavigate();
  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="font-display text-xl font-bold">Task Quotas</h1>
      </div>
      <p className="text-sm text-muted-foreground">View and manage task limits per membership level.</p>
      <div className="space-y-2">
        {(Object.entries(MEMBERSHIP_LIMITS) as [MembershipLevel, number][]).map(([level, limit]) => (
          <div key={level} className="rounded-xl border bg-card p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="capitalize">{MEMBERSHIP_LABELS[level]}</Badge>
              <span className="text-sm text-muted-foreground">membership</span>
            </div>
            <span className="text-lg font-bold font-display">{limit} tasks/day</span>
          </div>
        ))}
      </div>
    </div>
  );
}
