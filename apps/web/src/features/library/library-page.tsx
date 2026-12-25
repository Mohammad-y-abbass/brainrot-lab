import { Navigate, NavLink, useParams } from 'react-router';
import { cn } from '@/lib/cn';
import { useDocumentTitle } from '@/lib/hooks';
import { NotFound } from '../../app/not-found';
import { BackgroundSection } from './background-section';
import { CharacterSection } from './character-section';

const SECTIONS = [
  { path: 'characters', title: 'Characters', content: <CharacterSection /> },
  { path: 'backgrounds', title: 'Backgrounds', content: <BackgroundSection /> },
];

export default function LibraryPage() {
  const { section } = useParams();
  const current = SECTIONS.find((entry) => entry.path === section);
  useDocumentTitle(current?.title ?? 'Library');
  if (!section) return <Navigate to="/library/characters" replace />;
  if (!current) return <NotFound />;
  return (
    <main className="px-gutter mx-auto w-full max-w-[76rem] pt-6 pb-16 sm:pt-10">
      <h1 className="text-3xl">Library</h1>
      <nav
        aria-label="Library"
        className="scrollbar-none -mx-4 mt-6 flex gap-1 overflow-x-auto px-4 md:-mx-3 md:px-0"
      >
        {SECTIONS.map(({ path, title }) => (
          <NavLink
            key={path}
            to={`/library/${path}`}
            className={({ isActive }) =>
              cn(
                'flex h-9 shrink-0 items-center rounded-lg px-3 font-medium text-ink-soft transition-colors hover:bg-sunken hover:text-ink touch:h-11',
                isActive && 'bg-raised text-ink hover:bg-raised',
              )
            }
          >
            {title}
          </NavLink>
        ))}
      </nav>
      <div className="pt-6">{current.content}</div>
    </main>
  );
}
