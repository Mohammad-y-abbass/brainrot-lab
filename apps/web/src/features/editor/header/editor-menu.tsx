import {
  ClipboardPaste,
  Copy,
  Ellipsis,
  FileJson,
  FileText,
  Keyboard,
  Languages,
  Redo2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui/button';
import { Menu, MenuDivider, MenuItem } from '@/components/ui/menu';
import { downloadText, fileName } from '@/lib/download';
import { useProjectActions } from '../../home/use-project-actions';
import { useEditor, useEditorContext } from '../state/context';
import { ShortcutsDialog } from './shortcuts-dialog';
import { TranslateDialog } from './translate-dialog';

interface EditorMenuProps {
  onWrite: () => void;
  onPaste: () => void;
}

export function EditorMenu({ onWrite, onPaste }: EditorMenuProps) {
  const { store, characters, projectId, autosave } = useEditorContext();
  const [dialog, setDialog] = useState<'translate' | 'shortcuts' | null>(null);
  const { duplicate, remove } = useProjectActions();
  const canRedo = useEditor((state) => state.future.length > 0);
  const close = () => setDialog(null);

  const exportText = () => {
    const { title, lines } = store.getState().doc;
    const text = lines
      .map((line) => `${characters.get(line.characterId)?.name ?? 'Unknown'}: ${line.text}`)
      .join('\n');
    downloadText(fileName(title, 'txt'), `${text}\n`);
  };
  const exportJson = () => {
    const { doc } = store.getState();
    const script = {
      title: doc.title,
      language: doc.brief.language,
      lines: doc.lines.map(({ characterId, text, emotion, emphasis }) => ({
        character: characters.get(characterId)?.name ?? null,
        text,
        emotion,
        punchline: emphasis,
      })),
    };
    downloadText(fileName(doc.title, 'json'), JSON.stringify(script, null, 2), 'application/json');
  };

  return (
    <>
      <Menu
        trigger={
          <IconButton label="More actions">
            <Ellipsis aria-hidden />
          </IconButton>
        }
      >
        {/* Phones have no room for this one in the header. */}
        <MenuItem
          icon={<Redo2 aria-hidden />}
          disabled={!canRedo}
          onSelect={() => store.getState().redo()}
          className="sm:hidden"
        >
          Redo
        </MenuItem>
        <MenuItem icon={<Sparkles aria-hidden className="text-accent" />} onSelect={onWrite}>
          Write a new script
        </MenuItem>
        <MenuItem icon={<ClipboardPaste aria-hidden />} onSelect={onPaste}>
          Paste a script
        </MenuItem>
        <MenuItem icon={<Languages aria-hidden />} onSelect={() => setDialog('translate')}>
          Translate to a copy
        </MenuItem>
        <MenuDivider />
        <MenuItem icon={<FileText aria-hidden />} onSelect={exportText}>
          Export script as text
        </MenuItem>
        <MenuItem icon={<FileJson aria-hidden />} onSelect={exportJson}>
          Export script as JSON
        </MenuItem>
        <MenuDivider />
        <MenuItem
          icon={<Copy aria-hidden />}
          onSelect={() => duplicate.mutate({ id: projectId, before: () => autosave.flush() })}
        >
          Duplicate project
        </MenuItem>
        <MenuItem
          icon={<Keyboard aria-hidden />}
          onSelect={() => setDialog('shortcuts')}
          className="touch:hidden"
        >
          Keyboard shortcuts
        </MenuItem>
        <MenuDivider />
        <MenuItem
          icon={<Trash2 aria-hidden />}
          danger
          onSelect={() =>
            remove({ id: projectId, title: store.getState().doc.title, leaveTo: '/' })
          }
        >
          Delete project
        </MenuItem>
      </Menu>
      <TranslateDialog open={dialog === 'translate'} onClose={close} />
      <ShortcutsDialog open={dialog === 'shortcuts'} onClose={close} />
    </>
  );
}
