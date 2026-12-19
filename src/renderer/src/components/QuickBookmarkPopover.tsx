import { useEffect, useRef, useState } from 'react';
import { BookmarkPlus, X } from 'lucide-react';
import { formatTime } from '@shared/timeCalc';
import { useLibraryStore } from '../store/useLibraryStore';

interface QuickBookmarkPopoverProps {
  open: boolean;
  onClose: () => void;
  bookId: string | null;
  chapterId: string | null;
  chapterTitle: string;
  positionSec: number;
}

export function QuickBookmarkPopover({
  open,
  onClose,
  bookId,
  chapterId,
  chapterTitle,
  positionSec
}: QuickBookmarkPopoverProps) {
  const { createBookmark } = useLibraryStore();
  const [note, setNote] = useState('');
  const [capturedPositionSec, setCapturedPositionSec] = useState(positionSec);
  const [saving, setSaving] = useState(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const onCloseRef = useRef(onClose);
  const latestPositionRef = useRef(positionSec);

  onCloseRef.current = onClose;
  latestPositionRef.current = positionSec;

  // Reset draft & capture timestamp ONLY when opening transitions from false -> true
  useEffect(() => {
    if (!open) return;

    setNote('');
    setCapturedPositionSec(latestPositionRef.current);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 20);

    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onCloseRef.current();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open || !bookId || !chapterId) return null;

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await createBookmark({
        bookId,
        chapterId,
        positionSec: capturedPositionSec,
        note: note.trim()
      });
      onCloseRef.current();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      ref={panelRef}
      className="absolute right-0 bottom-12 w-80 p-4 rounded-2xl border border-[var(--border-strong)] z-40 backdrop-blur-xl"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--raw-surface) 94%, transparent)',
        boxShadow: 'var(--shadow-soft)'
      }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <BookmarkPlus className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>添加书签 (Bookmark)</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-2.5 px-2.5 py-2 rounded-xl bg-[var(--bg-app)]/70 border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
        <span className="truncate text-[var(--text-secondary)]">{chapterTitle}</span>
        <span className="font-semibold tabular-nums text-[var(--accent)] shrink-0">
          {formatTime(capturedPositionSec)}
        </span>
      </div>

      <input
        ref={inputRef}
        type="text"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void handleSave();
          }
        }}
        placeholder="输入简短备注（可选，回车立即保存）..."
        className="mt-3 w-full px-3 py-2 rounded-xl text-xs bg-[var(--bg-app)] border border-[var(--border-strong)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
      />

      <div className="mt-3 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] cursor-pointer"
        >
          取消
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer"
        >
          保存书签
        </button>
      </div>
    </div>
  );
}
