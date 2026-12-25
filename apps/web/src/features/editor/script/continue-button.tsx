import { Sparkles } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { SliderField } from '@/components/ui/controls';
import { Dialog } from '@/components/ui/dialog';
import { Field, Textarea } from '@/components/ui/field';
import { plural } from '@/lib/format';
import type { ScriptContinuer } from './use-continue-script';

export function ContinueButton({
  continuer,
  disabled,
}: {
  continuer: ScriptContinuer;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(3);
  const [instruction, setInstruction] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    continuer.ask({ count, instruction: instruction.trim() });
    setOpen(false);
  };

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        disabled={disabled || continuer.isPending}
        onClick={() => setOpen(true)}
      >
        <Sparkles aria-hidden className="text-accent" />
        <span className="@max-md:sr-only">Continue</span>
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        size="sm"
        title="Continue the script"
        description="The AI picks up after your last line. You approve the lines before they’re added."
        footer={
          <Button variant="primary" type="submit" form="continue-form">
            Write {plural(count, 'line')}
          </Button>
        }
      >
        <form id="continue-form" onSubmit={submit} className="flex flex-col gap-5">
          <SliderField
            label="How many lines"
            value={count}
            min={1}
            max={10}
            step={1}
            format={(value) => plural(value, 'line')}
            onChange={setCount}
            onCommit={setCount}
          />
          <Field label="What happens next?" hint="Optional.">
            <Textarea
              value={instruction}
              maxLength={500}
              placeholder="End on a twist that nobody expects"
              onChange={(event) => setInstruction(event.target.value)}
            />
          </Field>
        </form>
      </Dialog>
    </>
  );
}
