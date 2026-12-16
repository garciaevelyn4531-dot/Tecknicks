import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const languages = [
  { code: 'en', country: 'gb', name: 'English' },
  { code: 'de', country: 'de', name: 'German' },
  { code: 'fr', country: 'fr', name: 'French' },
  { code: 'nl', country: 'nl', name: 'Dutch' },
  { code: 'es', country: 'es', name: 'Spanish' },
] as const;

const flagUrl = (cc: string) => `https://flagcdn.com/w40/${cc}.png`;
const flagUrl2x = (cc: string) => `https://flagcdn.com/w80/${cc}.png 2x`;

export default function LanguageSelector() {
  const { i18n } = useTranslation();
  const current = languages.find(l => l.code === i18n.resolvedLanguage) ?? languages[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="relative h-8 w-8 rounded-full overflow-hidden ring-1 ring-border hover:ring-primary/50 transition-all duration-200 shadow-sm"
          aria-label="Select language"
        >
          <img
            src={flagUrl(current.country)}
            srcSet={flagUrl2x(current.country)}
            alt={current.code}
            className="absolute inset-0 h-full w-full object-cover"
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[160px]">
        {languages.map((lang) => (
          <DropdownMenuItem
            key={lang.code}
            onClick={() => i18n.changeLanguage(lang.code)}
            className={`flex items-center gap-2 cursor-pointer ${
              i18n.resolvedLanguage === lang.code ? 'bg-accent font-semibold' : ''
            }`}
          >
            <img
              src={flagUrl(lang.country)}
              srcSet={flagUrl2x(lang.country)}
              alt=""
              className="h-4 w-6 rounded-sm object-cover"
            />
            <span>{lang.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
