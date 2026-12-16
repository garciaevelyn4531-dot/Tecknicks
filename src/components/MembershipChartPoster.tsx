import { useActivity } from '@/context/ActivityContext';

export default function MembershipChartPoster() {
  const { data } = useActivity();

  return (
    <div className="relative w-full max-w-lg mx-auto rounded-2xl overflow-hidden shadow-2xl"
      style={{ background: 'radial-gradient(ellipse at 50% 30%, hsl(145 40% 14%), hsl(145 50% 6%) 70%)' }}>
      {/* Stars overlay */}
      <div className="absolute inset-0 opacity-30" style={{
        backgroundImage: 'radial-gradient(1px 1px at 15% 25%, white, transparent), radial-gradient(1px 1px at 45% 65%, white, transparent), radial-gradient(1px 1px at 75% 15%, white, transparent), radial-gradient(1px 1px at 85% 55%, white, transparent), radial-gradient(1px 1px at 25% 85%, white, transparent), radial-gradient(1px 1px at 55% 45%, white, transparent)',
      }} />

      <div className="relative z-10 p-6 pb-8 space-y-5">
        {/* Header */}
        <div className="text-center space-y-1">
          <p className="text-[hsl(145,67%,60%)] font-display font-black text-sm tracking-[0.2em] uppercase">Teknicks</p>
          <h2 className="font-display font-black text-xl text-white tracking-tight uppercase" style={{ textShadow: '0 0 20px hsl(145 67% 46% / 0.5)' }}>
            Membership Level Chart
          </h2>
          <p className="text-xs text-[hsl(145,25%,60%)]">Benefits and requirements for each level</p>
        </div>

        {/* Table */}
        <div className="rounded-xl border border-[hsl(145,50%,22%)] overflow-hidden bg-[hsl(145,40%,10%)/0.6] backdrop-blur-sm">
          {/* Table header */}
          <div className="grid grid-cols-4 gap-1 px-4 py-3 border-b border-[hsl(145,40%,20%)]">
            <span className="text-[10px] font-bold text-[hsl(145,30%,70%)] uppercase tracking-wider">Level</span>
            <span className="text-[10px] font-bold text-[hsl(145,30%,70%)] uppercase tracking-wider text-center">Deposit</span>
            <span className="text-[10px] font-bold text-[hsl(145,30%,70%)] uppercase tracking-wider text-center">Tasks/Day</span>
            <span className="text-[10px] font-bold text-[hsl(145,30%,70%)] uppercase tracking-wider text-center">Commission</span>
          </div>

          {/* Table rows */}
          {data.membershipData.map((row, i) => (
            <div key={i} className="grid grid-cols-4 gap-1 px-4 py-3 border-b border-[hsl(145,40%,15%)] last:border-0 hover:bg-[hsl(145,40%,15%)/0.3] transition-colors">
              <span className="text-sm font-bold text-[hsl(145,15%,85%)]">{row.level}</span>
              <span className="text-sm font-bold text-[hsl(45,90%,65%)] text-center">{row.deposit}</span>
              <span className="text-sm font-bold text-[hsl(145,67%,65%)] text-center">*{row.dailyTasks}*</span>
              <span className="text-sm font-bold text-[hsl(145,60%,60%)] text-center">{row.commission}</span>
            </div>
          ))}
        </div>

        {/* Terms */}
        <div className="space-y-2 pt-1">
          <p className="text-center font-display font-bold text-xs text-[hsl(145,30%,70%)] tracking-wider uppercase">Terms & Conditions</p>
          <div className="space-y-1.5">
            {data.checkInTerms.split('.').filter(s => s.trim()).map((line, i) => (
              <p key={i} className="text-[10px] text-[hsl(145,12%,60%)] leading-relaxed flex items-start gap-1.5">
                <span className="text-[hsl(145,60%,50%)] mt-px">•</span>
                <span>{line.trim()}.</span>
              </p>
            ))}
            <p className="text-[10px] text-[hsl(145,12%,60%)] leading-relaxed flex items-start gap-1.5">
              <span className="text-[hsl(145,60%,50%)] mt-px">•</span>
              <span>Do not hesitate to contact our online support for information.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
