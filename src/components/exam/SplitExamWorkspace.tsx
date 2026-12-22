import { useState, type ReactNode } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { Image as ImageIcon, PenLine } from 'lucide-react';
import { ComicViewer } from './ComicViewer';
import { RichScriptEditor } from './RichScriptEditor';

export interface SplitExamWorkspaceProps {
  imageUrls: string[];
  panelTitle?: string;
  editorKey: string;
  valueHtml: string;
  onChange: (payload: {
    html: string;
    json: Record<string, unknown>;
    plainText: string;
  }) => void;
  onPasteTelemetry?: (pastedCharCount: number) => void;
  placeholder?: string;
  editorHeaderSlot?: ReactNode;
  editorFooterSlot?: ReactNode;
}

export function SplitExamWorkspace({
  imageUrls,
  panelTitle,
  editorKey,
  valueHtml,
  onChange,
  onPasteTelemetry,
  placeholder,
  editorHeaderSlot,
  editorFooterSlot,
}: SplitExamWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<'panel' | 'editor'>('panel');

  return (
    <Tabs.Root
      value={activeTab}
      onValueChange={(value) => setActiveTab(value as 'panel' | 'editor')}
      className="w-full"
    >
      {/* Mobil / Dar Ekran Sekme Geçişi (< 960px) */}
      <Tabs.List
        aria-label="Çalışma alanı sekmeleri"
        className="mb-3 grid grid-cols-2 gap-1 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 min-[960px]:hidden"
      >
        <Tabs.Trigger
          value="panel"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-semibold text-[var(--ink-muted)] transition-colors data-[state=active]:bg-[var(--bg-elevated)] data-[state=active]:text-[var(--ink-heading)] data-[state=active]:shadow-[var(--shadow-control)] cursor-pointer"
        >
          <ImageIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Panel Görseli</span>
        </Tabs.Trigger>
        <Tabs.Trigger
          value="editor"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] px-3 text-sm font-semibold text-[var(--ink-muted)] transition-colors data-[state=active]:bg-[var(--bg-elevated)] data-[state=active]:text-[var(--ink-heading)] data-[state=active]:shadow-[var(--shadow-control)] cursor-pointer"
        >
          <PenLine className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Çeviri Editörü</span>
        </Tabs.Trigger>
      </Tabs.List>

      {/* Tekil bileşen örnekleri: mobilde forceMount + gizleme, masaüstünde (>= 960px) 2 sütunlu grid */}
      <div className="min-[960px]:grid min-[960px]:grid-cols-[minmax(0,1.15fr)_minmax(380px,0.85fr)] min-[960px]:items-start min-[960px]:gap-5">
        <Tabs.Content
          value="panel"
          forceMount
          tabIndex={-1}
          className="outline-none max-[959px]:data-[state=inactive]:hidden min-[960px]:sticky min-[960px]:top-[calc(var(--header-height)+1.25rem)]"
        >
          <ComicViewer imageUrls={imageUrls} title={panelTitle} />
        </Tabs.Content>

        <Tabs.Content
          value="editor"
          forceMount
          tabIndex={-1}
          className="flex flex-col gap-4 outline-none max-[959px]:data-[state=inactive]:hidden"
        >
          {editorHeaderSlot}
          <RichScriptEditor
            editorKey={editorKey}
            valueHtml={valueHtml}
            onChange={onChange}
            onPasteTelemetry={onPasteTelemetry}
            placeholder={placeholder}
            minHeightClassName="min-h-[320px] min-[960px]:min-h-[380px]"
          />
          {editorFooterSlot}
        </Tabs.Content>
      </div>
    </Tabs.Root>
  );
}
