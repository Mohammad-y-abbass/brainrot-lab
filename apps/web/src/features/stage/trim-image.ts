import { useQuery } from '@tanstack/react-query';

/** Working size for finding the edges. Drawings keep their full size when cropped. */
const MAX_SIDE = 1400;
const VISIBLE_ALPHA = 12;
/** Corner radius of a plain photo, as a share of its shorter side. The renderer uses the same. */
const PHOTO_CORNER = 0.08;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

async function load(url: string): Promise<HTMLCanvasElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const { naturalWidth: width, naturalHeight: height } = image;
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas
    .getContext('2d', { willReadFrequently: true })
    ?.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** The smallest box around everything that is not transparent. */
function visibleBox({ data, width, height }: ImageData): Box {
  const box = { left: width, top: height, right: 0, bottom: 0 };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if ((data[(y * width + x) * 4 + 3] ?? 0) <= VISIBLE_ALPHA) continue;
      box.left = Math.min(box.left, x);
      box.right = Math.max(box.right, x + 1);
      box.top = Math.min(box.top, y);
      box.bottom = Math.max(box.bottom, y + 1);
    }
  }
  return box.right === 0 ? { left: 0, top: 0, right: width, bottom: height } : box;
}

function boxOf(canvas: HTMLCanvasElement): Box {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('This browser cannot read images');
  return visibleBox(context.getImageData(0, 0, canvas.width, canvas.height));
}

/** A picture with no transparency at all, which the video shows as a card with round corners. */
function isPhoto(canvas: HTMLCanvasElement): boolean {
  const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
  if (!data) return false;
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) < 250) return false;
  return true;
}

async function crop(source: HTMLCanvasElement, box: Box): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = box.right - box.left;
  canvas.height = box.bottom - box.top;
  const context = canvas.getContext('2d');
  if (context && isPhoto(source)) {
    const { width, height } = canvas;
    context.roundRect(0, 0, width, height, Math.min(width, height) * PHOTO_CORNER);
    context.clip();
  }
  context?.drawImage(source, -box.left, -box.top);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
  if (!blob) throw new Error('Could not crop the image');
  return URL.createObjectURL(blob);
}

export interface FigureImages {
  idle: string;
  talking: string | null;
}

/** Trims both mouths of a character alike when they line up, exactly as the renderer does. */
async function trimFigure({ idle, talking }: FigureImages): Promise<FigureImages> {
  const still = await load(idle);
  const stillBox = boxOf(still);
  if (!talking) return { idle: await crop(still, stillBox), talking: null };
  const open = await load(talking);
  const openBox = boxOf(open);
  const aligned = open.width === still.width && open.height === still.height;
  const shared = {
    left: Math.min(stillBox.left, openBox.left),
    top: Math.min(stillBox.top, openBox.top),
    right: Math.max(stillBox.right, openBox.right),
    bottom: Math.max(stillBox.bottom, openBox.bottom),
  };
  return {
    idle: await crop(still, aligned ? shared : stillBox),
    talking: await crop(open, aligned ? shared : openBox),
  };
}

/** A character's pictures without the empty space around them, so feet meet the floor. */
export function useFigureImages(idle: string | null, talking: string | null): FigureImages | null {
  const { data, error } = useQuery({
    queryKey: ['figure', idle, talking],
    queryFn: () => trimFigure({ idle: idle ?? '', talking }),
    enabled: idle !== null,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
  // The untrimmed pictures are still better than none.
  if (error && idle) return { idle, talking };
  return data ?? null;
}
