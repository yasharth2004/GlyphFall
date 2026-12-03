import { useState } from 'react';

export interface SourceItem {
  id: string;
  label: string;
  url?: string;
  rawHtml?: string;
  isBuiltin: boolean;
}

export interface WorkspaceHeaderProps {
  sources: SourceItem[];
  activeSourceId: string;
  isLoading: boolean;
  onSelectSource: (id: string) => void;
  onRenameSource: (id: string, newLabel: string) => void;
  onReloadSource: (id: string) => void;
  onRemoveSource: (id: string) => void;
  onTriggerUpload: () => void;
  exportOpen: boolean;
  onToggleExport: () => void;
  onEnterPresentation: () => void;
}

export function WorkspaceHeader({
  sources,
  activeSourceId,
  isLoading,
  onSelectSource,
  onRenameSource,
  onReloadSource,
  onRemoveSource,
  onTriggerUpload,
  exportOpen,
  onToggleExport,
  onEnterPresentation,
}: WorkspaceHeaderProps) {
  const [isRenaming, setIsRenaming] = useState(false);
  const [draftName, setDraftName] = useState('');

  const activeSource = sources.find((s) => s.id === activeSourceId);

  const startRename = () => {
    if (!activeSource) return;
    setDraftName(activeSource.label);
    setIsRenaming(true);
  };

  const commitRename = () => {
    if (activeSource && draftName.trim()) {
      onRenameSource(activeSource.id, draftName.trim());
    }
    setIsRenaming(false);
  };

  return (
    <header className="workspace-header">
      <div className="brand-block">
        <span className="brand-title">Falling Typography</span>
        <span className="brand-subtitle">ASCII Reconstruction Studio</span>
      </div>

      <div className="source-toolbar" role="group" aria-label="Source management">
        {isRenaming && activeSource ? (
          <form
            className="rename-form"
            onSubmit={(e) => {
              e.preventDefault();
              commitRename();
            }}
          >
            <input
              type="text"
              value={draftName}
              maxLength={48}
              autoFocus
              aria-label="Rename active source"
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitRename}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setIsRenaming(false);
              }}
            />
          </form>
        ) : (
          <select
            className="source-select"
            value={activeSourceId}
            disabled={isLoading || sources.length === 0}
            aria-label="Select active HTML source"
            onChange={(e) => onSelectSource(e.target.value)}
          >
            {sources.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        )}

        <button
          type="button"
          className="hud-btn"
          disabled={!activeSource || isLoading}
          onClick={startRename}
          title="Rename loaded source for this session"
        >
          Rename
        </button>
        <button
          type="button"
          className="hud-btn"
          disabled={!activeSource || isLoading}
          onClick={() => activeSource && onReloadSource(activeSource.id)}
          title="Reload current source"
        >
          Reload
        </button>
        <button
          type="button"
          className="hud-btn"
          disabled={!activeSource || sources.length <= 1 || isLoading}
          onClick={() => activeSource && onRemoveSource(activeSource.id)}
          title="Remove active source from session"
        >
          Remove
        </button>
        <button
          type="button"
          className="hud-btn"
          disabled={isLoading}
          onClick={onTriggerUpload}
        >
          Upload HTML
        </button>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className={`hud-btn ${exportOpen ? 'active' : ''}`}
          aria-expanded={exportOpen}
          onClick={onToggleExport}
        >
          Export &amp; Share
        </button>
        <button
          type="button"
          className="hud-btn"
          onClick={onEnterPresentation}
          title="Enter fullscreen presentation mode"
        >
          Present
        </button>
      </div>
    </header>
  );
}
