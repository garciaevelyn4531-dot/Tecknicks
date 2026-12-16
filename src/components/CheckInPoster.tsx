import { useActivity } from '@/context/ActivityContext';

export default function CheckInPoster() {
  const { data } = useActivity();

  return (
    <div className="relative w-full max-w-lg mx-auto rounded-2xl overflow-hidden shadow-2xl"
      style={{ background: 'radial-gradient(ellipse at 50% 30%, hsl(145 40% 14%), hsl(145 50% 6%) 70%)' }}>
      {/* Stars overlay */}
      <div className="absolute inset-0 opacity-30" style={{
        backgroundImage: 'radial-gradient(1px 1px at 20% 30%, white, transparent), radial-gradient(1px 1px at 40% 70%, white, transparent), radial-gradient(1px 1px at 60% 20%, white, transparent), radial-gradient(1px 1px at 80% 50%, white, transparent), radial-gradient(1px 1px at 10% 80%, white, transparent), radial-gradient(1px 1px at 70% 90%, white, transparent), radial-gradient(1px 1px at 50% 50%, white, transparent), radial-gradient(1px 1px at 90% 15%, white, transparent)',
      }} />

      <div className="relative z-10 p-6 pb-8 space-y-5">
        {/* Header */}
        <div className="text-center space-y-1">
          <p className="text-[hsl(145,67%,60%)] font-display font-black text-sm tracking-[0.2em] uppercase">Teknicks</p>
          <h2 className="font-display font-black text-2xl text-white tracking-tight" style={{ textShadow: '0 0 20px hsl(145 67% 46% / 0.5)' }}>
            Check In Program
          </h2>
        </div>

        {/* Milestones */}
        <div className="space-y-3">
          {data.checkInProgram.map((m, i) => (
            <div key={i} className="flex items-center gap-3 rounded-xl p-3 border border-[hsl(145,50%,22%)] bg-[hsl(145,40%,10%)/0.7] backdrop-blur-sm">
              <div className="h-12 w-12 rounded-lg flex items-center justify-center shrink-0"
                style={{ background: 'linear-gradient(135deg, hsl(145 67% 32%), hsl(145 67% 50%))' }}>
                <span className="font-display font-black text-lg text-white">{String(m.day).padStart(2, '0')}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-[hsl(145,25%,60%)] font-medium">Check-in</p>
                <p className="text-sm text-[hsl(145,15%,82%)] font-bold">Day {m.day}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="font-display font-black text-xl text-[hsl(45,90%,60%)]" style={{ textShadow: '0 0 12px hsl(45 90% 50% / 0.3)' }}>
                  {m.reward}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* Terms */}
        <div className="space-y-2 pt-2">
          <p className="text-center font-display font-bold text-xs text-[hsl(145,30%,70%)] tracking-wider uppercase">Terms & Conditions</p>
          <div className="space-y-1.5">
            {data.checkInTerms.split('.').filter(s => s.trim()).map((line, i) => (
              <p key={i} className="text-[10px] text-[hsl(145,12%,60%)] leading-relaxed flex items-start gap-1.5">
                <span className="text-[hsl(145,60%,50%)] mt-px">•</span>
                <span>{line.trim()}.</span>
              </p>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
