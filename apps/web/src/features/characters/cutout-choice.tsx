import type { Asset } from '@brainrot-lab/shared';
import { RadioGroup } from 'radix-ui';
import type { Picture } from './use-picture';

const CHECKERED =
  'bg-[repeating-conic-gradient(var(--color-line)_0_25%,var(--color-surface)_0_50%)] bg-[length:16px_16px]';

interface CutoutChoiceProps {
  picture: Picture;
  chosenId: string | null;
  onChoose: (asset: Asset) => void;
}

/** Before and after, side by side on a checkerboard, so leftovers of the background are easy to see. */
export function CutoutChoice({ picture, chosenId, onChoose }: CutoutChoiceProps) {
  const { original, cutout } = picture;
  if (!original || !cutout) return null;
  const options = [
    { asset: cutout, label: 'Background removed' },
    { asset: original, label: 'Original' },
  ];
  return (
    <RadioGroup.Root
      aria-label="Which picture to use"
      value={chosenId ?? ''}
      onValueChange={(id) => onChoose(id === original.id ? original : cutout)}
      className="mt-4 grid grid-cols-2 gap-3"
    >
      {options.map(({ asset, label }) => (
        <RadioGroup.Item
          key={asset.id}
          value={asset.id}
          className="group min-w-0 rounded-xl text-left"
        >
          <span
            className={`block h-32 overflow-hidden rounded-xl p-2 group-data-[state=checked]:outline-3 group-data-[state=checked]:outline-ink group-data-[state=checked]:outline-offset-2 ${CHECKERED}`}
          >
            <img src={asset.url} alt="" className="size-full object-contain" />
          </span>
          <span className="mt-2 block text-ink-soft text-sm group-data-[state=checked]:font-semibold group-data-[state=checked]:text-ink">
            {label}
          </span>
        </RadioGroup.Item>
      ))}
    </RadioGroup.Root>
  );
}
