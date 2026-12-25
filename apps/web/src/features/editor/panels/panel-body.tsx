import { useEditor, useEditorContext } from '../state/context';
import { PANELS, type PanelId } from './registry';

export function PanelBody({ id }: { id: PanelId }) {
  const { store } = useEditorContext();
  const video = useEditor((state) => state.doc.video);
  const panel = PANELS.find((entry) => entry.id === id);
  return panel?.render({ video, onChange: store.getState().setVideo });
}
