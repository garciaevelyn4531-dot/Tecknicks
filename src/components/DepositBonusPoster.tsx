import { Coins, Banknote, Wallet, Vault, Crown, Gift, Star } from 'lucide-react';

const tiers = [
  { icon: Coins,    range: '500 - 1499',     label: 'DEPOSIT OF',       bonus: '5%'  },
  { icon: Banknote, range: '1500 - 4999',    label: 'DEPOSITS BETWEEN', bonus: '7%'  },
  { icon: Wallet,   range: '5000 - 9999',    label: 'DEPOSITS BETWEEN', bonus: '9%'  },
  { icon: Vault,    range: '10,000+',        label: 'DEPOSITS OVER',    bonus: '12%' },
];

export default function DepositBonusPoster() {
  return (
    <div
      className="relative w-full max-w-lg mx-auto rounded-2xl overflow-hidden shadow-2xl"
      style={{ background: 'radial-gradient(ellipse at 50% 25%, hsl(145 45% 16%), hsl(145 55% 5%) 75%)' }}
    >
      {/* Stars + dot pattern overlay */}
      <div
        className="absolute inset-0 opacity-30 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(1px 1px at 12% 18%, white, transparent), radial-gradient(1px 1px at 42% 62%, white, transparent), radial-gradient(1px 1px at 78% 12%, white, transparent), radial-gradient(1px 1px at 88% 58%, white, transparent), radial-gradient(1px 1px at 22% 82%, white, transparent), radial-gradient(1px 1px at 58% 42%, white, transparent), radial-gradient(1.5px 1.5px at 65% 88%, hsl(45 90% 65%), transparent)',
        }}
      />
      {/* Diagonal light rays */}
      <div
        className="absolute inset-0 opacity-25 pointer-events-none"
        style={{
          background:
            'conic-gradient(from 220deg at 50% 0%, transparent 0deg, hsl(145 67% 46% / 0.4) 25deg, transparent 50deg, transparent 180deg, hsl(45 90% 55% / 0.25) 200deg, transparent 230deg)',
        }}
      />

      <div className="relative z-10 px-6 pt-7 pb-6 space-y-5">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <Crown className="h-7 w-7 text-[hsl(45,90%,60%)] drop-shadow-[0_0_8px_hsl(45,90%,55%/0.7)]" fill="currentColor" />
          </div>
          <h2
            className="font-display font-black text-3xl tracking-tight uppercase leading-none text-white"
            style={{ textShadow: '0 2px 0 hsl(145 60% 25%), 0 0 18px hsl(145 67% 46% / 0.6)' }}
          >
            Deposit
          </h2>
          <h2
            className="font-display font-black text-4xl tracking-tight uppercase leading-none"
            style={{
              background: 'linear-gradient(180deg, hsl(45 95% 70%) 0%, hsl(45 95% 50%) 60%, hsl(35 90% 40%) 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              filter: 'drop-shadow(0 2px 4px hsl(35 90% 25% / 0.6)) drop-shadow(0 0 14px hsl(45 90% 55% / 0.4))',
            }}
          >
            Bonuses!
          </h2>
          <div className="inline-block px-4 py-1.5 rounded border border-[hsl(145,67%,46%)] bg-[hsl(145,40%,10%)/0.6]">
            <p className="text-[10px] font-bold text-[hsl(145,15%,90%)] tracking-[0.15em] uppercase">
              The more you deposit, the more you earn!
            </p>
          </div>
        </div>

        {/* Tier list */}
        <div className="space-y-2.5">
          {tiers.map(({ icon: Icon, range, label, bonus }) => (
            <div
              key={range}
              className="relative rounded-xl border border-[hsl(145,50%,28%)] overflow-hidden"
              style={{
                background:
                  'linear-gradient(180deg, hsl(145 45% 14%) 0%, hsl(145 50% 8%) 100%)',
                boxShadow: 'inset 0 1px 0 hsl(145 60% 30% / 0.5), 0 2px 8px hsl(145 60% 4% / 0.6)',
              }}
            >
              <div className="flex items-stretch">
                {/* Icon */}
                <div className="flex items-center justify-center pl-3 pr-2">
                  <div className="h-11 w-11 rounded-full border border-[hsl(145,67%,46%)] bg-[hsl(145,50%,10%)] flex items-center justify-center">
                    <Icon className="h-5 w-5 text-[hsl(145,67%,70%)]" strokeWidth={1.75} />
                  </div>
                </div>

                {/* Range text */}
                <div className="flex-1 py-2.5 pl-1 pr-2 flex flex-col justify-center">
                  <p className="text-[9px] font-bold text-[hsl(145,15%,90%)] tracking-wider uppercase leading-tight">
                    {label}
                  </p>
                  <p
                    className="font-display font-black text-xl leading-none my-0.5"
                    style={{
                      background: 'linear-gradient(180deg, hsl(45 95% 70%) 0%, hsl(45 90% 50%) 100%)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                    }}
                  >
                    {range}
                  </p>
                  <p className="text-[9px] font-bold text-[hsl(145,15%,90%)] tracking-wider uppercase leading-tight">
                    Will Receive A
                  </p>
                </div>

                {/* Divider */}
                <div className="w-px my-2 bg-[hsl(145,50%,28%)]" />

                {/* Bonus */}
                <div className="flex items-center gap-2 px-3 min-w-[125px]">
                  <span
                    className="font-display font-black text-3xl leading-none"
                    style={{
                      background: 'linear-gradient(180deg, hsl(45 95% 72%) 0%, hsl(45 95% 50%) 55%, hsl(35 90% 38%) 100%)',
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      filter: 'drop-shadow(0 1px 2px hsl(35 90% 20% / 0.5))',
                    }}
                  >
                    {bonus}
                  </span>
                  <div className="leading-tight">
                    <p className="text-[10px] font-bold text-[hsl(145,15%,92%)] uppercase">Deposit</p>
                    <p className="text-[10px] font-bold text-[hsl(145,15%,92%)] uppercase">Bonus</p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="relative pt-2">
          <div className="flex items-center justify-center gap-3">
            <Gift className="h-7 w-7 text-[hsl(45,90%,60%)] drop-shadow-[0_0_8px_hsl(45,90%,55%/0.6)]" />
            <div className="text-center">
              <p
                className="font-display font-black text-base uppercase tracking-tight leading-tight"
                style={{
                  background: 'linear-gradient(180deg, hsl(0 0% 100%) 0%, hsl(145 20% 80%) 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  textShadow: '0 0 10px hsl(145 67% 46% / 0.4)',
                }}
              >
                ★ Bigger Deposit. ★
              </p>
              <p
                className="font-display font-black text-lg uppercase tracking-tight leading-tight"
                style={{
                  background: 'linear-gradient(180deg, hsl(45 95% 70%) 0%, hsl(45 90% 50%) 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                }}
              >
                Bigger Rewards!
              </p>
            </div>
            <Coins className="h-7 w-7 text-[hsl(45,90%,60%)] drop-shadow-[0_0_8px_hsl(45,90%,55%/0.6)]" />
          </div>
          <div className="flex items-center justify-center gap-1.5 mt-2">
            <Star className="h-3 w-3 fill-[hsl(45,90%,60%)] text-[hsl(45,90%,60%)]" />
            <Star className="h-3.5 w-3.5 fill-[hsl(45,90%,60%)] text-[hsl(45,90%,60%)]" />
            <Star className="h-3 w-3 fill-[hsl(45,90%,60%)] text-[hsl(45,90%,60%)]" />
          </div>
        </div>
      </div>
    </div>
  );
}