import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, Navigate, NavLink, useParams } from 'react-router';
import { cn } from '@/lib/cn';
import { useDocumentTitle, useMediaQuery } from '@/lib/hooks';
import { NotFound } from '../../app/not-found';
import { ProviderManager } from './providers/provider-manager';
import { RenderingSection } from './rendering-section';
import { ScriptSection } from './script-section';
import { SystemSection } from './system-section';
import { VideoDefaultsSection } from './video-defaults-section';

interface SettingsEntry {
  path: string;
  title: string;
  hint: string;
  content: ReactNode;
}

const SECTIONS: SettingsEntry[] = [
  {
    path: 'ai',
    title: 'AI models',
    hint: 'Who writes your scripts',
    content: <ProviderManager key="llm" kind="llm" />,
  },
  {
    path: 'voices',
    title: 'Voices',
    hint: 'Who speaks them',
    content: <ProviderManager key="tts" kind="tts" />,
  },
  {
    path: 'defaults',
    title: 'New videos',
    hint: 'Starting style and format',
    content: <VideoDefaultsSection />,
  },
  {
    path: 'script',
    title: 'Writing',
    hint: 'Language and house style',
    content: <ScriptSection />,
  },
  {
    path: 'rendering',
    title: 'Rendering',
    hint: 'Quality, speed and storage',
    content: <RenderingSection />,
  },
  {
    path: 'system',
    title: 'System',
    hint: 'Status and sign-in',
    content: <SystemSection />,
  },
];

export default function SettingsPage() {
  const { section } = useParams();
  const hasRoom = useMediaQuery('(width >= 48rem)');
  const current = SECTIONS.find((entry) => entry.path === section);
  useDocumentTitle(current?.title ?? 'Settings');
  if (section && !current) return <NotFound />;
  if (!current && hasRoom) return <Navigate to="/settings/ai" replace />;

  // On phones the list and each section are separate screens.
  if (!hasRoom && current) {
    return (
      <main className="px-gutter pt-3 pb-12">
        <Link to="/settings" className="-ml-1 inline-flex h-11 items-center gap-1.5 text-ink-soft">
          <ArrowLeft aria-hidden className="size-5" /> Settings
        </Link>
        <h1 className="sr-only">Settings</h1>
        <div className="mt-2">{current.content}</div>
      </main>
    );
  }
  return (
    <main className="px-gutter mx-auto w-full max-w-[76rem] pt-6 pb-16 sm:pt-10">
      <h1 className="text-3xl">Settings</h1>
      <div className="mt-5 gap-14 md:mt-8 md:grid md:grid-cols-[13rem_minmax(0,1fr)] lg:gap-20">
        <nav aria-label="Settings" className="self-start md:sticky md:top-24">
          <ul className="max-md:divide-y max-md:border-y md:-ml-3 md:flex md:flex-col md:gap-1">
            {SECTIONS.map(({ path, title, hint }) => (
              <li key={path}>
                <NavLink
                  to={`/settings/${path}`}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center text-ink-soft transition-colors hover:text-ink md:rounded-lg max-md:min-h-16 md:h-9 md:px-3 md:hover:bg-sunken',
                      isActive &&
                        'font-semibold text-ink md:bg-raised md:text-ink md:hover:bg-raised md:hover:text-ink',
                    )
                  }
                >
                  <span className="flex-1">
                    <span className="block max-md:font-semibold max-md:text-ink">{title}</span>
                    <span className="block text-ink-faint text-sm md:hidden">{hint}</span>
                  </span>
                  <ChevronRight aria-hidden className="size-4 text-ink-faint md:hidden" />
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        {current?.content}
      </div>
    </main>
  );
}
