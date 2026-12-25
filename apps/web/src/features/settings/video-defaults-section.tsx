import type { VideoSettings } from '@brainrot-lab/shared';
import type { ReactNode } from 'react';
import { LoadError, Skeleton } from '@/components/ui/feedback';
import { BackgroundPanel } from '../style/background-panel';
import { CaptionsPanel } from '../style/captions-panel';
import { EffectsPanel } from '../style/effects-panel';
import { FormatPanel } from '../style/format-panel';
import type { StylePanelProps } from '../style/types';
import { SettingsSection } from './section';
import { useDebouncedSettings } from './use-debounced-settings';
import { useSettings } from './use-settings';

export function VideoDefaultsSection() {
  const { settings, error, refetch } = useSettings();
  return (
    <SettingsSection
      title="New videos"
      intro="Every new video starts with this look. Changing it leaves existing projects alone."
    >
      {error && !settings && <LoadError what="your settings" error={error} onRetry={refetch} />}
      {!settings && !error && <Skeleton className="h-96" />}
      {settings && <Defaults initial={settings.video} />}
    </SettingsSection>
  );
}

function Defaults({ initial }: { initial: VideoSettings }) {
  const [video, change] = useDebouncedSettings(initial, (next) => ({ video: next }));
  const style: StylePanelProps = {
    video,
    onChange: (patch) => change((current) => ({ ...current, ...patch })),
  };
  return (
    <>
      <Group title="Format">
        <FormatPanel {...style} />
      </Group>
      <Group title="Captions">
        <CaptionsPanel {...style} />
      </Group>
      <Group title="Background">
        <BackgroundPanel {...style} />
      </Group>
      <Group title="Effects">
        <EffectsPanel {...style} />
      </Group>
    </>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t pt-6">
      <h3 className="mb-4 font-semibold text-lg">{title}</h3>
      {children}
    </section>
  );
}
