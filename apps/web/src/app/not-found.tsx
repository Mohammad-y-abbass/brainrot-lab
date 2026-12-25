import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/ui/logo';
import { useDocumentTitle } from '@/lib/hooks';

interface NotFoundProps {
  title?: string;
  body?: string;
}

export function NotFound({
  title = 'Nobody’s talking here',
  body = 'This page doesn’t exist. The link may be old or mistyped.',
}: NotFoundProps) {
  useDocumentTitle('Not found');
  return (
    <main className="px-gutter mx-auto flex w-full max-w-[76rem] flex-col items-start pt-16 pb-20 sm:pt-28">
      <Logo className="mb-6 size-24" />
      <h1 className="max-w-lg text-3xl sm:text-[2.75rem] sm:leading-none">{title}</h1>
      <p className="mt-3 text-ink-soft text-lg">{body}</p>
      <Button size="lg" className="mt-7" asChild>
        <Link to="/">Go to your projects</Link>
      </Button>
    </main>
  );
}
