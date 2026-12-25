import { useEditor, useEditorContext } from '../state/context';

export function TitleField() {
  const { store } = useEditorContext();
  const title = useEditor((state) => state.doc.title);
  return (
    <input
      aria-label="Video title"
      data-history="script"
      dir="auto"
      value={title}
      maxLength={140}
      placeholder="Name this video"
      onChange={(event) => store.getState().setTitle(event.target.value)}
      onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
      className="field-sizing-content h-10 min-w-24 max-w-full truncate rounded-lg bg-transparent px-2 font-display text-xl placeholder:text-ink-faint hover:bg-sunken focus:bg-surface max-sm:w-full"
    />
  );
}
