import type { Render } from '@brainrot-lab/shared';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { downloadUrl } from './render-state';

export function DownloadLinks({ render }: { render: Render }) {
  return (
    <>
      {render.videoUrl && (
        <Button variant="primary" asChild>
          <a href={downloadUrl(render.videoUrl)} download>
            <Download aria-hidden /> Download video
          </a>
        </Button>
      )}
      {render.srtUrl && (
        <Button asChild>
          <a href={downloadUrl(render.srtUrl)} download aria-label="Download subtitles as SRT">
            SRT
          </a>
        </Button>
      )}
      {render.vttUrl && (
        <Button asChild>
          <a href={downloadUrl(render.vttUrl)} download aria-label="Download subtitles as VTT">
            VTT
          </a>
        </Button>
      )}
    </>
  );
}
