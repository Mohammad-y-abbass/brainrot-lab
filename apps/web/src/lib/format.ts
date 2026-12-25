import type { Emotion, RenderQuality, Tone } from '@brainrot-lab/shared';

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = -1;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function formatAgo(iso: string, now = Date.now()): string {
  const seconds = (new Date(iso).getTime() - now) / 1000;
  const age = Math.abs(seconds);
  if (age < 45) return 'just now';
  if (age < 3600) return relative.format(Math.round(seconds / 60), 'minute');
  if (age < 86_400) return relative.format(Math.round(seconds / 3600), 'hour');
  if (age < 7 * 86_400) return relative.format(Math.round(seconds / 86_400), 'day');
  return new Date(iso).toLocaleDateString('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

export const TONE_LABELS: Record<Tone, string> = {
  funny: 'Funny',
  educational: 'Educational',
  dramatic: 'Dramatic',
  sarcastic: 'Sarcastic',
  wholesome: 'Wholesome',
  debate: 'Debate',
  storytime: 'Storytime',
};

export const EMOTION_LABELS: Record<Emotion, string> = {
  neutral: 'Neutral',
  happy: 'Happy',
  excited: 'Excited',
  angry: 'Angry',
  sad: 'Sad',
  surprised: 'Surprised',
  sarcastic: 'Sarcastic',
  whisper: 'Whispering',
};

export const QUALITY_INFO: Record<RenderQuality, { label: string; hint: string }> = {
  draft: { label: 'Draft', hint: 'Fastest. For checking timing and voices.' },
  standard: { label: 'Standard', hint: 'Good for posting. Balanced speed and size.' },
  high: { label: 'High', hint: 'Best picture. Slower, larger file.' },
};

export const DURATIONS = [15, 30, 45, 60, 90, 120, 180] as const;

export const LANGUAGES = [
  'English',
  'Spanish',
  'Portuguese',
  'French',
  'German',
  'Italian',
  'Dutch',
  'Polish',
  'Turkish',
  'Arabic',
  'Hebrew',
  'Hindi',
  'Urdu',
  'Bengali',
  'Indonesian',
  'Vietnamese',
  'Thai',
  'Japanese',
  'Korean',
  'Chinese',
  'Russian',
  'Ukrainian',
  'Greek',
  'Swedish',
] as const;
