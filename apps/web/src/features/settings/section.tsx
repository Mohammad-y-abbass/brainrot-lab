import type { ReactNode } from 'react';

export function SettingsSection({
  title,
  intro,
  children,
}: {
  title: string;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="max-w-2xl">
      <h2 className="text-3xl md:text-2xl">{title}</h2>
      <p className="mt-1.5 text-ink-soft">{intro}</p>
      <div className="mt-8 flex flex-col gap-7">{children}</div>
    </section>
  );
}
