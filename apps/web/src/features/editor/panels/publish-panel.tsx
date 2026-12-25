import { useMutation } from '@tanstack/react-query';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { Button, IconButton } from '@/components/ui/button';
import { Notice } from '@/components/ui/feedback';
import { api, errorMessage } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { useFlash } from '@/lib/hooks';
import { useEditor, useEditorContext } from '../state/context';

export function PublishPanel() {
  const { projectId, autosave, store } = useEditorContext();
  const kit = useEditor((state) => state.doc.publishKit);
  const title = useEditor((state) => state.doc.title);
  const hasLines = useEditor((state) => state.doc.lines.some((line) => line.text.trim()));
  const generate = useMutation({
    mutationFn: async () => {
      await autosave.flush();
      return api.projects.publishKit(projectId);
    },
    onSuccess: (result) => store.getState().setPublishKit(result),
  });

  return (
    <div className="flex flex-col gap-6">
      {!kit && (
        <p className="text-ink-soft">
          Get title ideas, a description and hashtags written from your script, ready to copy when
          you post.
        </p>
      )}
      {generate.error && <Notice tone="danger">{errorMessage(generate.error)}</Notice>}
      {kit && (
        <>
          <section>
            <h3 className="mb-1 font-sans font-semibold text-sm">Titles</h3>
            <ul className="divide-y">
              {kit.titles.map((option) => (
                <li key={option} className="flex items-center gap-1 py-1">
                  <span dir="auto" className="min-w-0 flex-1">
                    {option}
                  </span>
                  {option !== title && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => store.getState().setTitle(option)}
                    >
                      Use
                    </Button>
                  )}
                  <CopyButton label="Copy title" text={option} />
                </li>
              ))}
            </ul>
          </section>
          <CopySection title="Description" text={kit.description} />
          <CopySection
            title="Hashtags"
            text={kit.hashtags.map((tag) => (tag.startsWith('#') ? tag : `#${tag}`)).join(' ')}
          />
        </>
      )}
      <Button
        className="self-start"
        disabled={!hasLines}
        loading={generate.isPending}
        onClick={() => generate.mutate()}
      >
        {kit ? 'Write new ones' : 'Write titles and hashtags'}
      </Button>
      {!hasLines && <p className="text-ink-faint text-sm">Write a line or two first.</p>}
    </div>
  );
}

function CopySection({ title, text }: { title: string; text: string }) {
  return (
    <section>
      <div className="flex items-center justify-between">
        <h3 className="font-sans font-semibold text-sm">{title}</h3>
        <CopyButton label={`Copy ${title.toLowerCase()}`} text={text} />
      </div>
      <p dir="auto" className="whitespace-pre-wrap text-ink-soft">
        {text}
      </p>
    </section>
  );
}

function CopyButton({ label, text }: { label: string; text: string }) {
  const [copied, flash] = useFlash();
  const copy = async () => {
    if (await copyText(text)) flash();
    else toast.error('Couldn’t copy', { description: 'Select the text and copy it by hand.' });
  };
  return (
    <IconButton label={copied ? 'Copied' : label} onClick={copy}>
      {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
    </IconButton>
  );
}
