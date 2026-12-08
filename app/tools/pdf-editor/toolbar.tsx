import { cn } from "cn";
import { Fragment, type RefObject } from "react";
import {
  ArrowUpRightIcon,
  CalendarIcon,
  CheckIcon,
  CircleFillIcon,
  CircleIcon,
  EraserIcon,
  EyeOffIcon,
  FileScanIcon,
  FormMarksIcon,
  HighlighterIcon,
  type IconComponent,
  ImagePlusIcon,
  LineSegmentIcon,
  LoaderCircleIcon,
  MousePointer2Icon,
  PenToolIcon,
  Redo2Icon,
  RotateCwIcon,
  ShapesIcon,
  SignatureIcon,
  SquareIcon,
  TextCursorInputIcon,
  TypeIcon,
  Undo2Icon,
  XIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from "~/components/icons";
import { Button } from "~/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import { toggleVariants } from "~/components/ui/toggle-variants";
import { Tip } from "~/components/ui/tooltip";
import { useMessages } from "~/i18n/context";
import { type EncodedImage, zoomSteps } from "./document";
import type { EditorTool, ShapeKind } from "./logic";
import type { MarkKind } from "./shapes";

export type MarkTool = MarkKind | "date";
export type Reading = "loading" | "ready" | "empty" | "scanned" | "turned" | "failed";
export type PageText = { reading: Reading; onOcr: () => void; onRetry: () => void; onTurn: () => void };

type ToolSpec = { id: EditorTool; icon: IconComponent; key: string };

const toolGroups: ToolSpec[][] = [
  [{ id: "select", icon: MousePointer2Icon, key: "v" }],
  [
    { id: "text", icon: TypeIcon, key: "t" },
    { id: "edit", icon: TextCursorInputIcon, key: "e" },
    { id: "signature", icon: SignatureIcon, key: "s" },
    { id: "mark", icon: FormMarksIcon, key: "m" },
  ],
  [
    { id: "highlight", icon: HighlighterIcon, key: "h" },
    { id: "shape", icon: ShapesIcon, key: "r" },
    { id: "whiteout", icon: EraserIcon, key: "w" },
    { id: "redact", icon: EyeOffIcon, key: "x" },
    { id: "draw", icon: PenToolIcon, key: "d" },
  ],
];

const shapeIcons: Record<ShapeKind, IconComponent> = { rect: SquareIcon, ellipse: CircleIcon, line: LineSegmentIcon, arrow: ArrowUpRightIcon };
const shapeKinds: readonly ShapeKind[] = ["rect", "ellipse", "line", "arrow"];
const markIcons: Record<MarkKind, IconComponent> = { check: CheckIcon, cross: XIcon, dot: CircleFillIcon };
const markKinds: readonly MarkKind[] = ["check", "cross", "dot"];

export const imageKey = "i";
export const toolKeys = new Map(toolGroups.flat().map((spec) => [spec.key, spec.id]));

const toolIds = new Set<string>(toolGroups.flat().map((spec) => spec.id));

const toolLook =
  "h-auto min-w-13 flex-col gap-1 px-1.5 py-1.5 text-[11px] leading-none font-medium text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs aria-pressed:ring-1 aria-pressed:ring-foreground/10 dark:aria-pressed:bg-white/12 [&_svg:not([class*='size-'])]:size-[18px]";

const optionLook =
  "text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground aria-pressed:shadow-xs aria-pressed:ring-1 aria-pressed:ring-foreground/10 dark:aria-pressed:bg-white/12";

function isTool(value: string | undefined): value is EditorTool {
  return value !== undefined && toolIds.has(value);
}

function isShapeKind(value: string | undefined): value is ShapeKind {
  return shapeKinds.some((kind) => kind === value);
}

function isMarkTool(value: string | undefined): value is MarkTool {
  return value === "date" || markKinds.some((kind) => kind === value);
}

function ToolRow({
  tool,
  imageInput,
  onTool,
  onImage,
}: {
  tool: EditorTool;
  imageInput: RefObject<HTMLInputElement | null>;
  onTool: (tool: EditorTool) => void;
  onImage: (file: File) => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  return (
    <div className="-mx-1 overflow-x-auto px-1 pt-0.5 pb-1.5 [scrollbar-width:thin]">
      <div className="flex w-max items-center gap-0.5">
        <ToggleGroup
          aria-label={t.toolbar}
          value={[tool]}
          onValueChange={(value) => {
            const [next] = value;
            if (isTool(next)) onTool(next);
          }}
          deselectable={false}
          spacing={0.5}
        >
          {toolGroups.map((group, index) => (
            <Fragment key={group[0].id}>
              {index > 0 && <span aria-hidden className="mx-1 h-8 w-px shrink-0 bg-border" />}
              {group.map(({ id, icon: Icon, key }) => (
                <Tip key={id} label={t.tools[id]} shortcut={key} describes>
                  <ToggleGroupItem value={id} className={toolLook}>
                    <Icon aria-hidden />
                    {t.tools[id]}
                  </ToggleGroupItem>
                </Tip>
              ))}
            </Fragment>
          ))}
        </ToggleGroup>
        <Tip label={t.tools.image} shortcut={imageKey} describes>
          <button type="button" onClick={() => imageInput.current?.click()} className={cn(toggleVariants(), toolLook)}>
            <ImagePlusIcon aria-hidden />
            {t.tools.image}
          </button>
        </Tip>
        <input
          ref={imageInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label={t.tools.image}
          tabIndex={-1}
          className="hidden"
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = "";
            if (chosen) onImage(chosen);
          }}
        />
      </div>
    </div>
  );
}

function ShapeOptions({ shape, onShape }: { shape: ShapeKind; onShape: (shape: ShapeKind) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  return (
    <ToggleGroup
      aria-label={t.shapeKind}
      value={[shape]}
      onValueChange={(value) => {
        const [next] = value;
        if (isShapeKind(next)) onShape(next);
      }}
      deselectable={false}
      size="sm"
      spacing={0.5}
      className="flex-wrap"
    >
      {shapeKinds.map((kind) => {
        const Icon = shapeIcons[kind];
        return (
          <ToggleGroupItem key={kind} value={kind} className={optionLook}>
            <Icon aria-hidden />
            {t.shapes[kind]}
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

function MarkOptions({ mark, onMark }: { mark: MarkTool; onMark: (mark: MarkTool) => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  return (
    <ToggleGroup
      aria-label={t.markKind}
      value={[mark]}
      onValueChange={(value) => {
        const [next] = value;
        if (isMarkTool(next)) onMark(next);
      }}
      deselectable={false}
      size="sm"
      spacing={0.5}
    >
      {markKinds.map((kind) => {
        const Icon = markIcons[kind];
        return (
          <Tip key={kind} label={t.marks[kind]}>
            <ToggleGroupItem value={kind} aria-label={t.marks[kind]} className={cn(optionLook, "px-2")}>
              <Icon aria-hidden className={kind === "dot" ? "size-2.5" : "size-4"} />
            </ToggleGroupItem>
          </Tip>
        );
      })}
      <ToggleGroupItem value="date" className={optionLook}>
        <CalendarIcon aria-hidden />
        {t.marks.date}
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

function SignatureOptions({ image, onSignature }: { image: EncodedImage | null; onSignature: () => void }) {
  const t = useMessages().tools["pdf-editor"].ui;
  return (
    <div className="flex min-w-0 items-center gap-2">
      {image && (
        <span className="grid h-8 w-20 shrink-0 place-items-center rounded-md border bg-white px-1.5">
          <img src={image.dataUrl} alt={t.signatureTitle} className="max-h-6 max-w-full object-contain" />
        </span>
      )}
      <Button variant="outline" size="sm" onClick={onSignature}>
        <SignatureIcon />
        {image ? t.changeSignature : t.createSignature}
      </Button>
    </div>
  );
}

function EditDetails({ text }: { text: PageText }) {
  const messages = useMessages();
  const t = messages.tools["pdf-editor"].ui;
  const note = "min-w-0 text-[13px] leading-snug text-pretty text-muted-foreground";
  const { reading } = text;
  if (reading === "loading") {
    return (
      <p role="status" className={cn(note, "flex items-center gap-2")}>
        <LoaderCircleIcon aria-hidden className="size-3.5 shrink-0 animate-spin" />
        {t.reading}
      </p>
    );
  }
  if (reading === "ready" || reading === "empty") {
    return (
      <p role={reading === "empty" ? "status" : undefined} className={note}>
        {reading === "empty" ? t.noText : t.hints.edit}
      </p>
    );
  }
  const actions = {
    scanned: { note: t.scanned, label: t.toOcr(messages.tools["pdf-ocr"].name), icon: FileScanIcon, run: text.onOcr },
    turned: { note: t.turnedText, label: t.turnPage, icon: RotateCwIcon, run: text.onTurn },
    failed: { note: t.readFailed, label: messages.app.retry, icon: null, run: text.onRetry },
  };
  const { note: said, label, icon: Icon, run } = actions[reading];
  return (
    <div role="status" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
      <p className={note}>{said}</p>
      <Button variant="outline" size="sm" onClick={run}>
        {Icon && <Icon />}
        {label}
      </Button>
    </div>
  );
}

function ToolDetails({
  tool,
  shape,
  mark,
  signature,
  text,
  onShape,
  onMark,
  onSignature,
}: {
  tool: EditorTool;
  shape: ShapeKind;
  mark: MarkTool;
  signature: EncodedImage | null;
  text: PageText;
  onShape: (shape: ShapeKind) => void;
  onMark: (mark: MarkTool) => void;
  onSignature: () => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  if (tool === "shape") return <ShapeOptions shape={shape} onShape={onShape} />;
  if (tool === "mark") return <MarkOptions mark={mark} onMark={onMark} />;
  if (tool === "signature") return <SignatureOptions image={signature} onSignature={onSignature} />;
  if (tool === "edit") return <EditDetails text={text} />;
  return <p className="min-w-0 text-[13px] leading-snug text-pretty text-muted-foreground">{t.hints[tool]}</p>;
}

export function EditorBar({
  tool,
  shape,
  mark,
  signature,
  text,
  canUndo,
  canRedo,
  zoom,
  imageInput,
  onTool,
  onShape,
  onMark,
  onSignature,
  onImage,
  onUndo,
  onRedo,
  onZoom,
}: {
  tool: EditorTool;
  shape: ShapeKind;
  mark: MarkTool;
  signature: EncodedImage | null;
  text: PageText;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  imageInput: RefObject<HTMLInputElement | null>;
  onTool: (tool: EditorTool) => void;
  onShape: (shape: ShapeKind) => void;
  onMark: (mark: MarkTool) => void;
  onSignature: () => void;
  onImage: (file: File) => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoom: (zoom: number) => void;
}) {
  const t = useMessages().tools["pdf-editor"].ui;
  return (
    <div className="grid gap-1.5">
      <ToolRow tool={tool} imageInput={imageInput} onTool={onTool} onImage={onImage} />
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 items-center">
          <ToolDetails
            tool={tool}
            shape={shape}
            mark={mark}
            signature={signature}
            text={text}
            onShape={onShape}
            onMark={onMark}
            onSignature={onSignature}
          />
        </div>
        <div className="ml-auto flex items-center">
          <Tip label={t.undo} shortcut="mod+z">
            <Button variant="ghost" size="icon-sm" aria-label={t.undo} disabled={!canUndo} onClick={onUndo}>
              <Undo2Icon />
            </Button>
          </Tip>
          <Tip label={t.redo} shortcut="mod+shift+z">
            <Button variant="ghost" size="icon-sm" aria-label={t.redo} disabled={!canRedo} onClick={onRedo}>
              <Redo2Icon />
            </Button>
          </Tip>
          <Tip label={t.zoomOut}>
            <Button variant="ghost" size="icon-sm" aria-label={t.zoomOut} disabled={zoom === 0} onClick={() => onZoom(zoom - 1)} className="ml-1">
              <ZoomOutIcon />
            </Button>
          </Tip>
          <span className="w-10 text-center text-xs text-muted-foreground tabular-nums @max-md/canvas:hidden">{Math.round(zoomSteps[zoom] * 100)}%</span>
          <Tip label={t.zoomIn}>
            <Button variant="ghost" size="icon-sm" aria-label={t.zoomIn} disabled={zoom === zoomSteps.length - 1} onClick={() => onZoom(zoom + 1)}>
              <ZoomInIcon />
            </Button>
          </Tip>
        </div>
      </div>
    </div>
  );
}
