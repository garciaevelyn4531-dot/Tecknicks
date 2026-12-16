import { useState, useEffect } from 'react';
import { ArrowLeft, TrendingUp, Users, CalendarCheck, Award, ChevronRight, ArrowUpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { useActivity } from '@/context/ActivityContext';
import { useAuth } from '@/context/AuthContext';
import { addTransaction } from '@/lib/transactionStore';
import { MEMBERSHIP_DEPOSITS, getNextLevels, getUpgradeTarget, addUpgradeRequest, getUpgradeRequests } from '@/lib/upgradeStore';
import { MEMBERSHIP_LABELS, type MembershipLevel } from '@/types/membership';
import { toast } from 'sonner';
import { fetchProfile } from '@/lib/profileStore';
import { Progress } from '@/components/ui/progress';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

import badgeNormal from '@/assets/badge-normal.png';
import badgeSilver from '@/assets/badge-silver.png';
import badgeGold from '@/assets/badge-gold.png';
import badgePlatinum from '@/assets/badge-platinum.png';
import badgeDiamond from '@/assets/badge-diamond.png';
import CheckInPoster from '@/components/CheckInPoster';
import MembershipChartPoster from '@/components/MembershipChartPoster';
import DepositBonusPoster from '@/components/DepositBonusPoster';

const levelConfig: Record<string, { img: string; border: string; btnBg: string; btnText: string; btnBorder: string }> = {
  Normal: {
    img: badgeNormal,
    border: 'border-[hsl(210,50%,30%)]',
    btnBg: 'bg-[hsl(210,10%,35%)]', btnText: 'text-white', btnBorder: 'border-[hsl(210,10%,45%)]',
  },
  Silver: {
    img: badgeSilver,
    border: 'border-[hsl(0,0%,40%)]',
    btnBg: 'bg-[hsl(0,0%,35%)]', btnText: 'text-white', btnBorder: 'border-[hsl(0,0%,50%)]',
  },
  Gold: {
    img: badgeGold,
    border: 'border-[hsl(35,80%,45%)]',
    btnBg: 'bg-[hsl(35,85%,45%)]', btnText: 'text-white', btnBorder: 'border-[hsl(35,85%,55%)]',
  },
  Platinum: {
    img: badgePlatinum,
    border: 'border-[hsl(145,40%,35%)]',
    btnBg: 'bg-[hsl(145,55%,38%)]', btnText: 'text-white', btnBorder: 'border-[hsl(145,55%,48%)]',
  },
  Diamond: {
    img: badgeDiamond,
    border: 'border-[hsl(210,70%,45%)]',
    btnBg: 'bg-[hsl(210,75%,45%)]', btnText: 'text-white', btnBorder: 'border-[hsl(210,75%,55%)]',
  },
};

export default function ActivityInfo() {
  const navigate = useNavigate();
  const { data } = useActivity();
  const { user } = useAuth();

  const currentLevel = user?.membership || 'normal';
  const levelKey = currentLevel.toLowerCase() as MembershipLevel;

  const [userBalance, setUserBalance] = useState<number>(0);

  useEffect(() => {
    if (!user || user.role === 'admin') return;
    fetchProfile(user.id).then(p => {
      if (p) setUserBalance(p.balance);
    });
  }, [user]);

  const handleUpgrade = (targetLevelLabel: string) => {
    if (!user) return;
    const targetLevel = targetLevelLabel.toLowerCase() as MembershipLevel;
    
    // Check if already requested
    const existing = getUpgradeRequests().find(r => r.userId === user.id && r.targetLevel === targetLevel && r.status === 'pending');
    if (existing) {
      toast.error('You already have a pending upgrade request for this level.');
      return;
    }

    // Check balance
    const deposit = MEMBERSHIP_DEPOSITS[targetLevel];
    if (userBalance < deposit) {
      const deficit = deposit - userBalance;
      toast.error(`Insufficient balance! You need $${deposit} but only have $${userBalance.toFixed(2)}. You're $${deficit.toFixed(2)} short.`);
      return;
    }

    // Create upgrade transaction request
    addTransaction({
      id: Date.now().toString(),
      userId: user.id,
      userName: user.name,
      type: 'upgrade',
      crypto: 'Upgrade',
      amount: deposit,
      status: 'pending',
      tracking: '',
      date: new Date().toISOString().split('T')[0],
      txHash: '',
      upgradeTo: MEMBERSHIP_LABELS[targetLevel],
    });

    addUpgradeRequest({
      id: Date.now().toString(),
      userId: user.id,
      userName: user.name,
      currentLevel: levelKey,
      targetLevel,
      status: 'pending',
      requestedAt: new Date().toISOString(),
    });

    toast.success(`Upgrade request to ${MEMBERSHIP_LABELS[targetLevel]} submitted! Awaiting admin approval.`);
  };
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-primary to-primary/70 p-8 text-primary-foreground shadow-lg">
        <div className="flex items-center gap-4 mb-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/dashboard')} className="text-primary-foreground hover:bg-primary-foreground/10 h-11 w-11">
            <ArrowLeft className="h-6 w-6" strokeWidth={2.5} />
          </Button>
          <h1 className="font-display text-2xl font-black tracking-tight">Activities</h1>
        </div>
        <p className="text-sm text-primary-foreground/80 ml-[60px] font-medium">Earnings & Membership Information</p>
      </div>

      <Accordion type="single" collapsible className="space-y-4" defaultValue={undefined}>
        {/* Check In Program */}
        <AccordionItem value="checkin" className="rounded-2xl border-2 bg-card px-6 shadow-md">
          <AccordionTrigger className="py-6 hover:no-underline">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <CalendarCheck className="h-6 w-6 text-primary" strokeWidth={2.5} />
              </div>
              <div className="text-left">
                <p className="font-display font-black text-base uppercase tracking-wider">Check In Program</p>
                <p className="text-sm text-muted-foreground font-medium mt-0.5">Earn rewards for consecutive check-ins</p>
              </div>
            </div>
          </AccordionTrigger>
          <AccordionContent>
            <CheckInPoster />
          </AccordionContent>
        </AccordionItem>

        {/* Membership Level Chart */}
        <AccordionItem value="membership" className="rounded-2xl border-2 bg-card px-6 shadow-md">
          <AccordionTrigger className="py-6 hover:no-underline">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <TrendingUp className="h-6 w-6 text-primary" strokeWidth={2.5} />
              </div>
              <div className="text-left">
                <p className="font-display font-black text-base uppercase tracking-wider">Membership Level Chart</p>
                <p className="text-sm text-muted-foreground font-medium mt-0.5">Benefits and requirements for each level</p>
              </div>
            </div>
          </AccordionTrigger>
          <AccordionContent>
            <div className="space-y-6">
              <MembershipChartPoster />
              <DepositBonusPoster />
            </div>
          </AccordionContent>
        </AccordionItem>

        {/* Employee Levels */}
        <AccordionItem value="employee" className="rounded-2xl border-2 bg-card px-6 shadow-md">
          <AccordionTrigger className="py-6 hover:no-underline">
            <div className="flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <Users className="h-6 w-6 text-primary" strokeWidth={2.5} />
              </div>
              <div className="text-left">
                <p className="font-display font-black text-base uppercase tracking-wider">Membership Levels</p>
                <p className="text-sm text-muted-foreground font-medium mt-0.5">Full access details for each membership level</p>
              </div>
            </div>
          </AccordionTrigger>
          <AccordionContent>
             <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {data.employeeLevels.map(lvl => {
                const cfg = levelConfig[lvl.level] || levelConfig.Normal;
                return (
                  <div key={lvl.level} className={`rounded-2xl border ${cfg.border} p-6 hover:shadow-xl transition-all bg-[hsl(220,25%,12%)] shadow-lg`}>
                    <div className="flex flex-col items-center text-center mb-5">
                      <img src={cfg.img} alt={`${lvl.level} badge`} className="h-20 w-20 object-contain mb-3 drop-shadow-lg" />
                      <h4 className="font-display font-black text-lg text-white">{lvl.level}</h4>
                    </div>
                    <ul className="space-y-2.5 mb-5">
                      {lvl.perks.map(p => (
                        <li key={p} className="text-sm text-[hsl(220,10%,75%)] flex items-start gap-2 font-medium">
                          <span className="text-[hsl(220,10%,55%)] mt-0.5">•</span>
                          {p}
                        </li>
                      ))}
                    </ul>
                    {lvl.level.toLowerCase() !== currentLevel.toLowerCase() && (() => {
                      const targetLvl = lvl.level.toLowerCase() as MembershipLevel;
                      const cost = MEMBERSHIP_DEPOSITS[targetLvl];
                      const progress = Math.min((userBalance / cost) * 100, 100);
                      const canAfford = userBalance >= cost;
                      return (
                        <div className="space-y-2">
                          <div className="flex justify-between text-xs text-[hsl(220,10%,65%)]">
                            <span>${userBalance.toFixed(0)} / ${cost}</span>
                            <span>{progress.toFixed(0)}%</span>
                          </div>
                          <Progress value={progress} className="h-2" />
                          <Button
                            size="sm"
                            className={`w-full font-bold ${cfg.btnBg} ${cfg.btnText} hover:opacity-90 border ${cfg.btnBorder} rounded-lg`}
                            onClick={() => handleUpgrade(lvl.level)}
                          >
                            {canAfford ? `Upgrade to ${lvl.level}` : `Need $${(cost - userBalance).toFixed(0)} more`}
                          </Button>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
