import { FolderDown } from 'lucide-react';

interface DropZoneOverlayProps {
  visible: boolean;
}

export function DropZoneOverlay({ visible }: DropZoneOverlayProps) {
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-8 pointer-events-none">
      <div className="w-full max-w-md rounded-3xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg-surface)]/95 p-10 text-center shadow-2xl">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-4">
          <FolderDown className="w-8 h-8" />
        </div>
        <div className="text-lg font-semibold">松开即可导入有声书</div>
        <div className="text-xs text-[var(--text-secondary)] mt-2">
          支持文件夹批量自然排序，或单文件 MP3 / M4B / M4A / FLAC / OGG / WAV
        </div>
      </div>
    </div>
  );
}
