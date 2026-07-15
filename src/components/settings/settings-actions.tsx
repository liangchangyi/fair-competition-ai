type SettingsActionsProps = {
  dirty: boolean;
  saveMessage: string;
  onSave: () => void;
  onReset: () => void;
};

export function SettingsActions({
  dirty,
  saveMessage,
  onSave,
  onReset,
}: SettingsActionsProps) {
  return (
    <div className="flex flex-col items-stretch gap-3 sm:items-end">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex h-10 items-center justify-center rounded-sm border border-border bg-surface px-4 text-sm font-medium text-accent hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          恢复默认值
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={!dirty}
          className={[
            "inline-flex h-10 items-center justify-center rounded-sm px-4 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
            dirty
              ? "bg-accent text-white hover:bg-accent-hover"
              : "cursor-not-allowed border border-border bg-[#d9e0e8] text-muted",
          ].join(" ")}
        >
          保存设置
        </button>
      </div>
      {dirty ? (
        <p role="status" className="text-xs text-[#7a5b20]">
          存在未保存修改
        </p>
      ) : null}
      {saveMessage ? (
        <p role="status" className="text-xs text-accent">
          {saveMessage}
        </p>
      ) : null}
    </div>
  );
}
