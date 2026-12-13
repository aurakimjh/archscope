// ─────────────────────────────────────────────────────────────────────
// [한글] WailsFileDock.tsx — Wails 네이티브 파일 선택/드롭 도크.
//
// 책임/목적:
//   - 클릭 → Wails Dialogs.OpenFile(네이티브 OS 파일 선택 다이얼로그).
//   - macOS 드래그&드롭 → Wails 네이티브 드롭 이벤트에서 절대 경로를 획득.
//   - 선택된 파일은 `{ filePath, originalName, size }` 형태로 onSelect.
//
// 데이터 흐름: web 셸의 FileDock 은 multipart 업로드를 사용하지만
// 데스크톱 빌드는 절대경로만 EngineService 에 전달 → 분석기가 디스크에서
// 직접 읽음. (large file 도 메모리 복사 없이 빠르게 처리.)
//
// 의존성 주의: lucide-react 아이콘, shadcn/ui Card+Button, @wailsio/runtime
// Dialogs API 를 동시에 사용. 셸이 Wails v3 가 아닌 일반 브라우저에서
// 실행되면 Dialogs.OpenFile 이 동작하지 않으므로 데스크톱 전용입니다.
// ─────────────────────────────────────────────────────────────────────
import { File as FileIcon, Loader2, Upload, X } from "lucide-react";
import { Events } from "@wailsio/runtime";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import { Dialogs } from "@/bridge/dialogs";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getHelpText } from "@/help/helpCatalog";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";

import { HelpTip } from "./HelpTip";

// Wails-flavoured replacement for `apps/frontend/src/components/FileDock.tsx`.
//
// The web app's FileDock uploads bytes through the FastAPI multipart
// endpoint. The desktop build instead hands the engine an absolute file
// PATH — the analyzer reads the file directly from disk. Two affordances:
//
//   1. Click → `Dialogs.OpenFile` (Wails 3 native open dialog)
//   2. Finder drop → Wails sends the target and paths to the main WebView.
//
// The selection shape (`{ filePath, originalName, size }`) matches the
// web FileDock so the AccessLog page (and any later analyzer page that
// gets ported) can stay format-agnostic.

export type FileDockSelection = {
  filePath: string;
  originalName: string;
  size: number;
};

export type WailsFileDockProps = {
  /** Translated label shown above the dropzone. */
  label: string;
  /** Optional help text shown next to the title inside the dropzone. */
  helpText?: string | null;
  /** Optional helper text. */
  description?: string;
  /** Comma-separated `accept` value for the underlying input. */
  accept?: string;
  /** Currently selected file (controlled). */
  selected?: FileDockSelection | null;
  /** Currently selected files when the analyzer supports batch input. */
  selectedFiles?: FileDockSelection[];
  /** Called once the user picks or drops a file. */
  onSelect?: (file: FileDockSelection) => void;
  /** Called once the user picks or drops multiple files. */
  onSelectMany?: (files: FileDockSelection[]) => void;
  /** Called when the user clears the selection (X button). */
  onClear?: () => void;
  /** Translated copy for the call-to-action button. */
  browseLabel?: string;
  /** Translated copy for the drag-overlay text. */
  dropHereLabel?: string;
  /** Translated copy for an error banner. */
  errorLabel?: string;
  /** Render extra controls (selectors, etc.) inline next to the dropzone. */
  rightSlot?: ReactNode;
  /** When true the card uses the light "sticky top" treatment. */
  sticky?: boolean;
  className?: string;
  /** Wails dialog filters (DisplayName + Pattern). */
  fileFilters?: { displayName: string; pattern: string }[];
  /** Enables native multi-select and multi-file drop. */
  allowsMultipleSelection?: boolean;
};

function basenameOf(filePath: string): string {
  const segments = filePath.split(/[\\/]/);
  return segments[segments.length - 1] ?? filePath;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value.toFixed(value < 10 && index > 0 ? 1 : 0)} ${units[index]}`;
}

export function WailsFileDock({
  label,
  helpText,
  description,
  accept,
  selected,
  selectedFiles,
  onSelect,
  onSelectMany,
  onClear,
  browseLabel = "Browse",
  dropHereLabel = "Drop file to open",
  errorLabel = "Could not open file",
  rightSlot,
  sticky = true,
  className,
  fileFilters,
  allowsMultipleSelection = false,
}: WailsFileDockProps): React.JSX.Element {
  const { locale } = useI18n();
  const dragCounterRef = useRef(0);
  const [isDragOver, setIsDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dropTarget = useId();

  useEffect(() => {
    if (!selected) {
      setError(null);
    }
  }, [selected]);

  const selectedItems =
    selectedFiles && selectedFiles.length > 0
      ? selectedFiles
      : selected
      ? [selected]
      : [];
  const resolvedHelp =
    helpText === null ? null : helpText ?? getHelpText(locale, "fileDock");

  const emitNativeFiles = useCallback(
    (files: FileDockSelection[]) => {
      if (files.length === 0) return;
      if (allowsMultipleSelection && onSelectMany) {
        onSelectMany(files);
        return;
      }
      onSelect?.(files[0]);
    },
    [allowsMultipleSelection, onSelect, onSelectMany],
  );

  const toSelection = useCallback(
    (filePath: string, size: number, originalName?: string): FileDockSelection => ({
      filePath,
      size,
      originalName: originalName ?? basenameOf(filePath),
    }),
    [],
  );

  useEffect(() => {
    if (busy) return;
    return Events.On("desktop:files-dropped", (event) => {
      const drop = event.data as { target: string; paths: string[] };
      if (drop?.target !== dropTarget) return;
      setError(null);
      dragCounterRef.current = 0;
      setIsDragOver(false);
      emitNativeFiles(drop.paths.map((path) => toSelection(path, 0)));
    });
  }, [busy, dropTarget, emitNativeFiles, toSelection]);

  const openDialog = useCallback(async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const filters = (fileFilters ?? []).map((f) => ({
        DisplayName: f.displayName,
        Pattern: f.pattern,
      }));
      const result = await Dialogs.OpenFile({
        Title: label,
        Filters: filters.length > 0 ? filters : undefined,
        AllowsMultipleSelection: allowsMultipleSelection,
      });
      const filePaths = Array.isArray(result)
        ? (result as string[])
        : typeof result === "string" && result
        ? [result]
        : [];
      if (filePaths.length === 0) return;
      emitNativeFiles(filePaths.map((filePath) => toSelection(filePath, 0)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }, [
    allowsMultipleSelection,
    busy,
    emitNativeFiles,
    fileFilters,
    label,
    toSelection,
  ]);

  const handleDrop = useCallback(
    (event: DragEvent<HTMLDivElement>) => {
      event.preventDefault();
      event.stopPropagation();
      dragCounterRef.current = 0;
      setIsDragOver(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length === 0) return;
      // Keep the existing DOM drop path for hosts that provide File.path.
      const selections: FileDockSelection[] = [];
      for (const file of files) {
        const filePath = (file as File & { path?: string }).path;
        if (filePath) {
          selections.push(toSelection(filePath, file.size, file.name));
        }
      }
      if (selections.length === 0) {
        setError("Drop did not include an absolute path. Use Browse instead.");
        return;
      }
      emitNativeFiles(
        allowsMultipleSelection ? selections : selections.slice(0, 1),
      );
    },
    [allowsMultipleSelection, emitNativeFiles, toSelection],
  );

  const onDragEnter = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragCounterRef.current += 1;
    setIsDragOver(true);
  }, []);

  const onDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setIsDragOver(false);
    }
  }, []);

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  }, []);

  return (
    <Card
      className={cn(
        "file-dock",
        sticky &&
          "bg-background",
        className,
      )}
    >
      <CardContent className="file-dock-content">
        <div className="flex flex-wrap items-center gap-2">
          <div
            onDragEnter={onDragEnter}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={handleDrop}
            role="group"
            data-file-drop="true"
            data-file-drop-target={busy ? undefined : dropTarget}
            aria-label={label}
            data-accept={accept}
            className={cn(
              "group relative flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-dashed border-input/80 bg-muted/30 px-2 py-0.5 text-sm transition-colors",
              "hover:border-primary/60 hover:bg-muted/50 [&.file-drop-target-active]:border-primary [&.file-drop-target-active]:bg-primary/5",
              isDragOver && "border-primary bg-primary/5",
              busy && "pointer-events-none opacity-80",
            )}
          >
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="inline-flex min-w-0 max-w-full items-center gap-2 text-sm font-medium leading-tight">
                <span className="min-w-0 truncate" title={selectedItems.map(item => item.filePath).join("\n") || label}>{selectedItems.length ? selectedItems.map(item => item.originalName).join(" · ") : label}</span>
                {resolvedHelp && <HelpTip text={[description,resolvedHelp].filter(Boolean).join("\n")} />}
              </p>
              {selectedItems.length > 0 && (
                <div className="sr-only">
                  <FileIcon className="h-3 w-3 shrink-0" />
                  <span
                    className="truncate font-mono"
                    title={selectedItems.map((item) => item.filePath).join("\n")}
                  >
                    {selectedItems.length === 1
                      ? selectedItems[0].originalName
                      : `${selectedItems[0].originalName} +${selectedItems.length - 1}`}
                  </span>
                  {selectedItems.length === 1 && selectedItems[0].size > 0 && (
                    <>
                      <span className="shrink-0">·</span>
                      <span className="shrink-0 tabular-nums">
                        {formatBytes(selectedItems[0].size)}
                      </span>
                    </>
                  )}
                </div>
              )}
              {isDragOver && (
                <p className="mt-1 text-xs font-medium text-primary">
                  {dropHereLabel}
                </p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                data-open-file="true"
                size="sm"
                disabled={busy}
                onClick={(event) => {
                  event.stopPropagation();
                  void openDialog();
                }}
              >
                <Upload className="h-3.5 w-3.5" />
                {browseLabel}
              </Button>
              {selectedItems.length > 0 && onClear && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Clear file"
                  onClick={(event) => {
                    event.stopPropagation();
                    setError(null);
                    onClear();
                  }}
                >
                  <X />
                </Button>
              )}
            </div>
          </div>
          {rightSlot && (
            <div className="flex flex-shrink-0 items-stretch gap-2">
              {rightSlot}
            </div>
          )}
        </div>
        {error && (
          <p className="mt-2 rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
            {errorLabel}: {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
