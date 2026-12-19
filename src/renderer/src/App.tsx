import { useEffect, useRef, useState } from 'react';
import { audioController } from './audio/AudioController';
import { AppBackgroundLayer } from './components/AppBackgroundLayer';
import { BookDetailView } from './components/BookDetailView';
import { BookmarksView } from './components/BookmarksView';
import { DropZoneOverlay } from './components/DropZoneOverlay';
import { LibraryView } from './components/LibraryView';
import { PlayerBar } from './components/PlayerBar';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { useLibraryStore } from './store/useLibraryStore';
import { usePlayerStore } from './store/usePlayerStore';
import { useSettingsStore } from './store/useSettingsStore';

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

export function App() {
  const { books, selectedBookId, activeNav, toast, loadLibrary, importPaths, selectBook } =
    useLibraryStore();
  const { loadSettings } = useSettingsStore();

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [bookmarkTriggerNonce, setBookmarkTriggerNonce] = useState(0);
  const [sleepTimerTriggerNonce, setSleepTimerTriggerNonce] = useState(0);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    void (async () => {
      await loadSettings();
      audioController.syncFromSettings();
      await loadLibrary();
    })();
  }, [loadLibrary, loadSettings]);

  // Global keyboard shortcuts (Space, ArrowLeft/Right, Shift+Arrow, ArrowUp/Down, M, [, ], B, S)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.keyCode === 229) return;
      if (isEditableElement(e.target)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const settings = useSettingsStore.getState().settings;
      const player = usePlayerStore.getState();

      switch (e.code) {
        case 'Space': {
          e.preventDefault();
          if (e.repeat) return;
          if (document.activeElement instanceof HTMLButtonElement) {
            document.activeElement.blur();
          }
          void audioController.togglePlay();
          break;
        }
        case 'ArrowLeft': {
          e.preventDefault();
          if (e.shiftKey) {
            if (!e.repeat) void audioController.prevChapter();
          } else {
            audioController.skipBy(-settings.rewindStepSec);
          }
          break;
        }
        case 'ArrowRight': {
          e.preventDefault();
          if (e.shiftKey) {
            if (!e.repeat) void audioController.nextChapter();
          } else {
            audioController.skipBy(settings.forwardStepSec);
          }
          break;
        }
        case 'ArrowUp': {
          e.preventDefault();
          audioController.adjustVolumeBy(0.05);
          break;
        }
        case 'ArrowDown': {
          e.preventDefault();
          audioController.adjustVolumeBy(-0.05);
          break;
        }
        case 'KeyM': {
          e.preventDefault();
          if (!e.repeat) audioController.toggleMute();
          break;
        }
        case 'BracketLeft': {
          e.preventDefault();
          audioController.setPlaybackRate(player.playbackRate - 0.1);
          break;
        }
        case 'BracketRight': {
          e.preventDefault();
          audioController.setPlaybackRate(player.playbackRate + 0.1);
          break;
        }
        case 'KeyB': {
          if (player.bookId && player.chapterId) {
            e.preventDefault();
            if (!e.repeat) setBookmarkTriggerNonce((n) => n + 1);
          }
          break;
        }
        case 'KeyS': {
          e.preventDefault();
          if (!e.repeat) setSleepTimerTriggerNonce((n) => n + 1);
          break;
        }
        default:
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Global drag-and-drop support for folders and audio files
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setIsDraggingFile(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    };

    const onDragLeave = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDraggingFile(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingFile(false);

      const files = Array.from(e.dataTransfer?.files ?? []);
      const paths = files
        .map((file) => window.folioApi.getPathForFile(file))
        .filter((p): p is string => Boolean(p));

      if (paths.length === 0) return;

      void (async () => {
        const res = await importPaths(paths);
        if (res.imported.length === 1) {
          const book = res.imported[0];
          selectBook(book.id);
          await audioController.playBook(book.id);
        }
      })();
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importPaths, selectBook]);

  const selectedBook = books.find((b) => b.id === selectedBookId) ?? null;

  return (
    <div className="relative h-screen w-screen flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)] overflow-hidden">
      <AppBackgroundLayer />

      <div className="relative z-10 flex-1 flex min-h-0 overflow-hidden">
        <Sidebar />

        <main className="flex-1 min-w-0 h-full overflow-hidden relative">
          {activeNav === 'settings' ? (
            <SettingsView />
          ) : activeNav === 'bookmarks' ? (
            <BookmarksView />
          ) : activeNav === 'detail' && selectedBook ? (
            <BookDetailView book={selectedBook} />
          ) : (
            <LibraryView />
          )}

          {/* Global Toast */}
          {toast && (
            <div
              className={`fixed top-5 right-6 z-40 px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg border backdrop-blur-md transition-all ${
                toast.tone === 'error'
                  ? 'bg-[var(--danger-soft)] border-[var(--danger)]/40 text-[var(--danger)]'
                  : toast.tone === 'success'
                    ? 'bg-[var(--bg-surface)] border-[var(--accent)]/50 text-[var(--text-primary)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)]'
              }`}
            >
              {toast.text}
            </div>
          )}
        </main>
      </div>

      <PlayerBar
        bookmarkTriggerNonce={bookmarkTriggerNonce}
        sleepTimerTriggerNonce={sleepTimerTriggerNonce}
      />
      <DropZoneOverlay visible={isDraggingFile} />
    </div>
  );
}
