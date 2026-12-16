import { ArrowLeft, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';

export default function SlideshowImages() {
  const navigate = useNavigate();
  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => navigate('/admin')}><ArrowLeft className="h-5 w-5" /></Button>
        <h1 className="font-display text-xl font-bold">Slideshow Images</h1>
      </div>
      <p className="text-sm text-muted-foreground">Manage homepage slideshow images shown to all users.</p>
      <Button className="gap-2" onClick={() => toast.info('Upload feature coming soon')}><Plus className="h-4 w-4" /> Add Image</Button>
      <div className="rounded-xl border bg-card p-8 text-center">
        <p className="text-sm text-muted-foreground">No slideshow images configured yet.</p>
      </div>
    </div>
  );
}
