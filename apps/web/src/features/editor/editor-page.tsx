import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { LoadError, Spinner } from '@/components/ui/feedback';
import { ApiError } from '@/lib/api';
import { useDocumentTitle, useMediaQuery } from '@/lib/hooks';
import { queries } from '@/lib/queries';
import { ConnectionBanner } from '../../app/connection-banner';
import { NotFound } from '../../app/not-found';
import { EditorHeader } from './header/editor-header';
import { EditorMenu } from './header/editor-menu';
import { FullLayout } from './layouts/full-layout';
import { PhoneLayout } from './layouts/phone-layout';
import { RenderButton } from './render/render-button';
import { RenderDialog } from './render/render-dialog';
import { RenderLine } from './render/render-line';
import { useProjectRender } from './render/use-project-render';
import { PasteDialog } from './script/paste-dialog';
import { useContinueScript } from './script/use-continue-script';
import { useScriptWriter } from './script/use-script-writer';
import { WriteDialog } from './script/write-dialog';
import { useEditor, useEditorContext } from './state/context';
import { EditorProvider } from './state/provider';
import { useShortcuts } from './use-shortcuts';

/** Passed by the home page to start writing as soon as the editor opens. */
export interface EditorLocationState {
  write?: boolean;
}

export default function EditorPage() {
  const { projectId = '' } = useParams();
  // Keyed, so moving from one project to another starts over instead of reusing the last one's state.
  return <OpenProject key={projectId} projectId={projectId} />;
}

function OpenProject({ projectId }: { projectId: string }) {
  // Always read fresh: the editor keeps its own copy once open.
  const { data, error, isFetchedAfterMount, refetch } = useQuery({
    ...queries.project(projectId),
    refetchOnMount: 'always',
  });
  if (error instanceof ApiError && error.code === 'not_found') {
    return <NotFound title="This project doesn’t exist" body="It may have been deleted." />;
  }
  // A failed background refresh must not close an open editor, so only a missing project counts.
  if (error && !data) {
    return (
      <main className="px-gutter">
        <LoadError what="this project" error={error} onRetry={refetch} />
      </main>
    );
  }
  if (!data || !isFetchedAfterMount) {
    return (
      <div className="grid h-dvh place-items-center">
        <Spinner label="Opening project" />
      </div>
    );
  }
  return (
    <EditorProvider project={data}>
      <Editor />
    </EditorProvider>
  );
}

function Editor() {
  const { store, playback } = useEditorContext();
  const title = useEditor((state) => state.doc.title);
  const isPhone = useMediaQuery('(width < 45rem)');
  const [dialog, setDialog] = useState<'write' | 'paste' | 'render' | null>(null);
  const writer = useScriptWriter();
  const continuer = useContinueScript();
  const project = useProjectRender();
  useDocumentTitle(title || 'Untitled');
  useShortcuts();

  const location = useLocation();
  const navigate = useNavigate();
  const shouldWrite = (location.state as EditorLocationState | null)?.write === true;
  const { write } = writer;
  useEffect(() => {
    if (!shouldWrite) return;
    // Cleared first, so going back or reloading does not write the script again.
    void navigate('.', { replace: true, state: null });
    const { brief, cast } = store.getState().doc;
    write({ brief, cast });
  }, [shouldWrite, navigate, store, write]);

  useEffect(() => {
    if (dialog) playback.pause();
  }, [dialog, playback]);

  const openIf = (name: typeof dialog) => (open: boolean) => setDialog(open ? name : null);
  const script = {
    writer,
    continuer,
    onPaste: () => setDialog('paste'),
    onWrite: () => setDialog('write'),
  };
  const Layout = isPhone ? PhoneLayout : FullLayout;
  const renderButton = <RenderButton project={project} onClick={() => setDialog('render')} />;

  return (
    <div className="flex h-dvh flex-col overflow-hidden pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]">
      <ConnectionBanner />
      <EditorHeader>
        <EditorMenu onWrite={script.onWrite} onPaste={script.onPaste} />
        {!isPhone && renderButton}
      </EditorHeader>
      <RenderLine render={project.latest} />
      <Layout script={script} renderButton={renderButton} />
      <WriteDialog open={dialog === 'write'} onOpenChange={openIf('write')} onWrite={write} />
      <PasteDialog open={dialog === 'paste'} onOpenChange={openIf('paste')} />
      <RenderDialog open={dialog === 'render'} onOpenChange={openIf('render')} project={project} />
    </div>
  );
}
