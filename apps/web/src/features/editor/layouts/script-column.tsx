import { Composer } from '../script/composer';
import { Conversation } from '../script/conversation';
import { ScriptLength } from '../script/script-length';
import type { ScriptContinuer } from '../script/use-continue-script';
import type { ScriptWriter } from '../script/use-script-writer';

export interface ScriptProps {
  writer: ScriptWriter;
  continuer: ScriptContinuer;
  onPaste: () => void;
  onWrite: () => void;
}

export function ScriptColumn(props: ScriptProps) {
  return (
    <section aria-label="Script" className="@container flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="px-4 pt-3 pb-2.5 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <ScriptLength />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <Conversation {...props} />
        </div>
      </div>
      {/* A line added now would be lost when the new script arrives. */}
      {!props.writer.writing && (
        <div className="px-3 sm:px-6">
          <div className="mx-auto max-w-3xl">
            <Composer continuer={props.continuer} />
          </div>
        </div>
      )}
    </section>
  );
}
