import { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { addDocument, pdfToText } from '@/services/intake';
import { recomputeCase } from '@/services/analysis';
import { audit } from '@/services/review';
import { useAuth } from '@/services/auth';
import { useRuntime } from '@/store/runtime.store';
import type { DocumentKind } from '@/core/types';
import { KIND_META } from '@/components/shared/Evidence';
import { Icon } from '@/components/shared/Icon';

export async function ingestFiles(caseId: string, files: File[], onStatus?: (s: string) => void): Promise<string[]> {
  const notify = useRuntime.getState().notify;
  const reviewer = useAuth.getState().reviewer;
  const added: string[] = [];
  for (const f of files) {
    try {
      let text: string;
      let format: 'txt' | 'pdf' = 'txt';
      if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) {
        format = 'pdf';
        text = await pdfToText(f, (p, n) => onStatus?.(`${f.name}: extracting page ${p}/${n}`));
      } else if (/\.(txt|md|text)$/i.test(f.name) || f.type.startsWith('text/')) {
        text = await f.text();
      } else {
        notify(`${f.name}: unsupported type. Use .txt, .md or text-based .pdf`, 'warn');
        continue;
      }
      onStatus?.(`${f.name}: indexing`);
      const d = await addDocument(caseId, { name: f.name, text, format });
      added.push(d.code);
      await audit(caseId, reviewer, 'document_added', { code: d.code, sha256: d.sha256 });
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  }
  if (added.length) {
    await recomputeCase(caseId);
    notify(`Indexed ${added.join(', ')}`);
  }
  onStatus?.('');
  return added;
}

export function UploadButton({ caseId, label = 'Add evidence', icon = false }: { caseId: string; label?: string; icon?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  return (
    <>
      {icon ? (
        <button className="orb" style={{ ['--orb' as string]: '#3B82F6' }} onClick={() => input.current?.click()} disabled={!!status} title={status || 'Upload files'} aria-label="Upload files" data-testid="upload-btn">
          <Icon name="upload" size={18} />
        </button>
      ) : (
        <button className="btn" onClick={() => input.current?.click()} disabled={!!status}>
          <Icon name="upload" size={15} /> {status || label}
        </button>
      )}
      <input
        ref={input}
        type="file"
        multiple
        accept=".txt,.md,.pdf,text/plain,application/pdf"
        className="hidden"
        data-testid="file-input"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          await ingestFiles(caseId, files, setStatus);
        }}
      />
    </>
  );
}

export function PasteDialog({ caseId, icon = false }: { caseId: string; icon?: boolean }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<DocumentKind>('witness_statement');
  const [text, setText] = useState('');
  const notify = useRuntime((s) => s.notify);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {icon ? (
        <Dialog.Trigger className="orb" style={{ ['--orb' as string]: '#A855F7' }} title="Paste text" aria-label="Paste text">
          <Icon name="doc" size={18} />
        </Dialog.Trigger>
      ) : (
        <Dialog.Trigger className="btn">Paste text</Dialog.Trigger>
      )}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
        <Dialog.Content className="glass-panel fixed left-1/2 top-1/2 z-50 w-[min(680px,94vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6" aria-describedby={undefined}>
          <Dialog.Title className="font-display text-[20px]">Paste a document</Dialog.Title>
          <form
            className="mt-4 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await addDocument(caseId, { name: name || 'Pasted document', text, format: 'paste', kind });
                await recomputeCase(caseId);
                setOpen(false);
                setText('');
                setName('');
              } catch (err) {
                notify((err as Error).message, 'error');
              }
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <input className="field" placeholder="Title" value={name} onChange={(e) => setName(e.target.value)} />
              <select className="field" value={kind} onChange={(e) => setKind(e.target.value as DocumentKind)}>
                {(Object.keys(KIND_META) as DocumentKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_META[k].label}
                  </option>
                ))}
              </select>
            </div>
            <textarea className="field mono min-h-[260px] text-[12.5px]" required placeholder="Paste text. Blank lines separate paragraphs; [[page 2]] starts a new page." value={text} onChange={(e) => setText(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Dialog.Close className="btn" type="button">
                Cancel
              </Dialog.Close>
              <button className="btn btn-primary">Add document</button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
