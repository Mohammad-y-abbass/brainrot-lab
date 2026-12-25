import { FORMATS } from '@brainrot-lab/shared';
import {
  Captions,
  Image,
  type LucideIcon,
  Proportions,
  Send,
  Users,
  WandSparkles,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { BackgroundPanel } from '../../style/background-panel';
import { CaptionsPanel } from '../../style/captions-panel';
import { EffectsPanel } from '../../style/effects-panel';
import { FormatPanel } from '../../style/format-panel';
import type { StylePanelProps } from '../../style/types';
import type { EditorDoc } from '../state/document';
import { CastPanel } from './cast-panel';
import { PublishPanel } from './publish-panel';

export type PanelId = 'cast' | 'background' | 'captions' | 'effects' | 'format' | 'publish';

interface Panel {
  id: PanelId;
  label: string;
  icon: LucideIcon;
  /** One line about the current choice, for lists where the panel is closed. */
  summary: (doc: EditorDoc) => string;
  render: (style: StylePanelProps) => ReactNode;
}

const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export const PANELS: readonly Panel[] = [
  {
    id: 'cast',
    label: 'Cast',
    icon: Users,
    summary: ({ cast }) => (cast.length === 0 ? 'Nobody yet' : `${cast.length} in the video`),
    render: () => <CastPanel />,
  },
  {
    id: 'background',
    label: 'Background',
    icon: Image,
    summary: ({ video }) => (video.backgroundId ? 'Chosen' : 'Automatic'),
    render: (style) => <BackgroundPanel {...style} />,
  },
  {
    id: 'captions',
    label: 'Captions',
    icon: Captions,
    summary: ({ video: { captions } }) =>
      captions.style === 'none' ? 'Off' : `${capitalise(captions.style)}, ${captions.position}`,
    render: (style) => <CaptionsPanel {...style} />,
  },
  {
    id: 'effects',
    label: 'Effects',
    icon: WandSparkles,
    summary: ({ video: { effects } }) =>
      `${Object.values(effects).filter((value) => value === true).length} switched on`,
    render: (style) => <EffectsPanel {...style} />,
  },
  {
    id: 'format',
    label: 'Format',
    icon: Proportions,
    summary: ({ video }) => `${FORMATS[video.format].label}, ${FORMATS[video.format].ratio}`,
    render: (style) => <FormatPanel {...style} />,
  },
  {
    id: 'publish',
    label: 'Publish',
    icon: Send,
    summary: ({ publishKit }) => (publishKit ? 'Titles and hashtags ready' : 'Titles, hashtags'),
    render: () => <PublishPanel />,
  },
];
