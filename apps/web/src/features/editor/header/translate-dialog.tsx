import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Notice } from '@/components/ui/feedback';
import { Field } from '@/components/ui/field';
import { api, errorMessage } from '@/lib/api';
import { LanguageInput } from '../../brief/brief-options';
import { useEditorContext } from '../state/context';

export function TranslateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { projectId, autosave } = useEditorContext();
  const [language, setLanguage] = useState('');
  const navigate = useNavigate();
  const translate = useMutation({
    mutationFn: async (target: string) => {
      await autosave.flush();
      return api.projects.translate(projectId, target);
    },
    onSuccess: (copy) => {
      onClose();
      toast.success(`You’re now in the ${copy.brief.language} copy`);
      void navigate(`/projects/${copy.id}`);
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    translate.mutate(language.trim());
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      size="sm"
      title="Translate to a copy"
      description="Makes a new project with the script translated. This one stays as it is."
      footer={
        <Button
          variant="primary"
          type="submit"
          form="translate-form"
          loading={translate.isPending}
          disabled={language.trim().length < 2}
        >
          Translate script
        </Button>
      }
    >
      <form id="translate-form" onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Language" hint="Check that your voices speak it too.">
          <LanguageInput value={language} onChange={setLanguage} />
        </Field>
        {translate.error && <Notice tone="danger">{errorMessage(translate.error)}</Notice>}
      </form>
    </Dialog>
  );
}
