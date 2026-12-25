import { ChevronDown, LoaderCircle, Sparkles } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { Menu, MenuDivider, MenuItem } from '@/components/ui/menu';
import type { LineAction, RewriteRequest } from './use-line-rewrite';

const ACTIONS: { action: LineAction; label: string }[] = [
  { action: 'rewrite', label: 'Say it another way' },
  { action: 'funnier', label: 'Make it funnier' },
  { action: 'punchier', label: 'Make it punchier' },
  { action: 'shorter', label: 'Make it shorter' },
  { action: 'longer', label: 'Make it longer' },
];

interface RewriteMenuProps {
  busy: boolean;
  disabled: boolean;
  onRewrite: (request: RewriteRequest) => void;
}

export function RewriteMenu({ busy, disabled, onRewrite }: RewriteMenuProps) {
  const [asking, setAsking] = useState(false);
  const [instruction, setInstruction] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onRewrite({ action: 'rewrite', instruction: instruction.trim() });
    setAsking(false);
  };

  return (
    <>
      <Menu
        align="start"
        trigger={
          <Button size="sm" variant="ghost" disabled={disabled || busy}>
            {busy ? (
              <LoaderCircle aria-hidden className="animate-spin" />
            ) : (
              <Sparkles aria-hidden className="text-accent" />
            )}
            <span className="@max-lg:sr-only">Rewrite</span>
            <ChevronDown aria-hidden className="opacity-60 @max-lg:hidden" />
          </Button>
        }
      >
        {ACTIONS.map(({ action, label }) => (
          <MenuItem key={action} onSelect={() => onRewrite({ action })}>
            {label}
          </MenuItem>
        ))}
        <MenuDivider />
        <MenuItem onSelect={() => setAsking(true)}>Tell the AI what to change</MenuItem>
      </Menu>
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        size="sm"
        title="Change this line"
        footer={
          <Button
            variant="primary"
            type="submit"
            form="rewrite-form"
            disabled={!instruction.trim()}
          >
            Rewrite line
          </Button>
        }
      >
        <form id="rewrite-form" onSubmit={submit}>
          <Field
            label="What should change?"
            hint="You’ll see the new line before it replaces yours."
          >
            <Textarea
              value={instruction}
              maxLength={500}
              placeholder="Mention the parking ticket from earlier"
              onChange={(event) => setInstruction(event.target.value)}
            />
          </Field>
        </form>
      </Dialog>
    </>
  );
}
