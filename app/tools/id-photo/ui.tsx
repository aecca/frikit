import { DownloadIcon, FileTextIcon, LayoutGridIcon, SquareUserIcon } from "lucide-react";
import { type ReactNode, useId, useMemo, useRef, useState } from "react";
import { ContinueWith } from "~/components/continue-with";
import { FileDrop } from "~/components/file-drop";
import { FileList, FileRow } from "~/components/file-list";
import { NumberField } from "~/components/number-field";
import { PhotoCropper } from "~/components/photo-cropper";
import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { useMessages } from "~/i18n/context";
import { type Crop, openImage } from "~/lib/crop";
import { saveBlob } from "~/lib/download";
import { formatBytes } from "~/lib/files";
import type { Size } from "~/lib/geometry";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import { useObjectUrl } from "~/lib/object-url";
import type { Lang } from "~/lib/paths";
import {
  a4Grid,
  convertLength,
  customSize,
  guideArea,
  isBlurry,
  type LengthUnit,
  millimetersPer,
  type Output,
  outputName,
  photoPixels,
  photoSheetGrid,
  type PresetId,
  presetIds,
  presets,
  presetSize,
  readLength,
  sideLimits,
  sourceRegion,
} from "./logic";
import { makeFile, warmUp } from "./render";

type Picture = { id: string; file: File; blob?: Blob; source?: Size; preview?: Size; unreadable?: boolean };
type Choice = PresetId | "custom";
type Custom = { width: string; height: string; unit: LengthUnit };
type Status = { file: File } | "failed";

const outputs: Output[] = ["sheet", "a4", "single"];
const units: LengthUnit[] = ["cm", "mm"];

const outputIcons: Record<Output, ReactNode> = {
  sheet: <LayoutGridIcon />,
  a4: <FileTextIcon />,
  single: <SquareUserIcon />,
};

function Outputs({
  lang,
  size,
  ready,
  blurry,
  status,
  onDownload,
}: {
  lang: Lang;
  size: Size | null;
  ready: boolean;
  blurry: boolean;
  status?: Status;
  onDownload: (output: Output) => void;
}) {
  const t = useMessages().tools["id-photo"].ui;
  const locale = useNumberLocale(lang);
  const percent = useMemo(() => new Intl.NumberFormat(locale, { style: "percent" }).format(1), [locale]);
  const counts = size && { sheet: photoSheetGrid(size).count, a4: a4Grid(size).count, single: 1 };
  const photo = status !== undefined && status !== "failed" && status.file.type.startsWith("image/") ? status.file : undefined;

  function meta(output: Output) {
    if (!size || !counts) return null;
    if (output === "single") {
      const { width, height } = photoPixels(size);
      return `JPG · ${formatNumber(width, locale)} × ${formatNumber(height, locale)} px`;
    }
    const count = counts[output];
    if (count === 0) return t.noRoom;
    return `${t.copies(count, formatNumber(count, locale))} · ${output === "sheet" ? "JPG" : "PDF"}`;
  }

  return (
    <div className="grid gap-3">
      <FileList>
        {outputs.map((output) => (
          <FileRow key={output} icon={outputIcons[output]} name={t.outputs[output]} meta={meta(output)}>
            <Button
              variant={output === "sheet" ? "default" : "outline"}
              disabled={!ready || counts?.[output] === 0}
              aria-label={`${t.download}: ${t.outputs[output]}`}
              onClick={() => onDownload(output)}
            >
              <DownloadIcon />
              {t.download}
            </Button>
          </FileRow>
        ))}
      </FileList>
      <div className="grid gap-1 text-sm">
        <p className="text-muted-foreground">{t.print(percent)}</p>
        <p aria-live="polite" className="tabular-nums">
          {status === "failed" ? (
            <span className="text-destructive">{t.failed}</span>
          ) : status ? (
            <span className="text-muted-foreground">{t.done(status.file.name, formatBytes(status.file.size, locale))}</span>
          ) : blurry ? (
            t.blurry
          ) : null}
        </p>
      </div>
      {photo && <ContinueWith files={() => [photo]} />}
    </div>
  );
}

export default function IdPhoto({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["id-photo"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const id = useId();
  const [picture, setPicture] = useState<Picture>();
  const [choice, setChoice] = useState<Choice>(lang === "en" ? "2x2in" : "30x40");
  const [custom, setCustom] = useState<Custom>({ width: "", height: "", unit: "cm" });
  const [lastCustom, setLastCustom] = useState<Size>(() => presetSize("30x40"));
  const [crop, setCrop] = useState<Crop>();
  const [status, setStatus] = useState<Status>();
  const latest = useRef<string | undefined>(undefined);
  const url = useObjectUrl(picture?.blob ?? null);

  const size = choice === "custom" ? customSize(custom.width, custom.height, custom.unit, locale) : presetSize(choice);
  const frame = size ?? lastCustom;
  const ratio = frame.width / frame.height;
  const guide = choice === "custom" ? undefined : presets[choice].guide;
  const oval = guide && guideArea(guide, frame);
  const region =
    crop && picture?.preview && picture.source ? sourceRegion(crop, picture.preview, picture.source, ratio) : undefined;
  const blurry = region !== undefined && size !== null && isBlurry(region, size);
  const ready = Boolean(picture?.preview && crop && size);
  const number = (value: number) => formatNumber(value, locale);

  function sizeText(preset: PresetId) {
    const { width, height, unit } = presets[preset];
    return `${number(width)} × ${number(height)} ${unit === "in" ? t.inches : "cm"}`;
  }

  function choiceLabel(value: Choice) {
    if (value === "custom") return <span>{t.custom}</span>;
    return (
      <>
        <span>{sizeText(value)}</span>
        <span className="min-w-0 truncate text-muted-foreground">{t.purposes[value]}</span>
      </>
    );
  }

  const items = [
    ...presetIds.map((value) => ({ value, label: `${sizeText(value)}, ${t.purposes[value]}` })),
    { value: "custom" as const, label: t.custom },
  ];

  async function choose(files: File[]) {
    const file = files[0];
    if (!file) return;
    const pictureId = crypto.randomUUID();
    latest.current = pictureId;
    setPicture({ id: pictureId, file });
    setCrop(undefined);
    setStatus(undefined);
    warmUp();
    try {
      const opened = await openImage(file);
      if (latest.current !== pictureId) return;
      setPicture({ id: pictureId, file, blob: opened.blob, source: opened.source, preview: opened.preview });
    } catch {
      if (latest.current === pictureId) setPicture({ id: pictureId, file, unreadable: true });
    }
  }

  function changeCrop(next: Crop) {
    setCrop(next);
    setStatus(undefined);
  }

  function changeCustom(next: Custom) {
    setCustom(next);
    setStatus(undefined);
    const typed = customSize(next.width, next.height, next.unit, locale);
    if (typed) setLastCustom(typed);
  }

  function chooseSize(next: Choice) {
    setStatus(undefined);
    if (next === "custom" && !custom.width.trim() && !custom.height.trim()) {
      const factor = millimetersPer[custom.unit];
      setCustom({ ...custom, width: number(frame.width / factor), height: number(frame.height / factor) });
      setLastCustom(frame);
    }
    setChoice(next);
  }

  function changeUnit(unit: LengthUnit) {
    const convert = (text: string) => {
      const value = convertLength(text, custom.unit, unit, locale);
      return value === null ? text : number(value);
    };
    changeCustom({ width: convert(custom.width), height: convert(custom.height), unit });
  }

  async function download(output: Output) {
    if (!picture?.preview || !crop || !size) return;
    const pictureId = picture.id;
    setStatus(undefined);
    try {
      const blob = await makeFile(output, picture.file, crop, picture.preview, size);
      const file = new File([blob], outputName(output, size, texts.fileWords), { type: blob.type });
      saveBlob(file, file.name);
      if (latest.current === pictureId) setStatus({ file });
    } catch {
      if (latest.current === pictureId) setStatus("failed");
    }
  }

  if (!picture) return <FileDrop lang={lang} kind="image" onFiles={choose} />;

  if (picture.unreadable) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="alert" className="text-destructive">
          {t.unreadable}
        </p>
        <FileDrop lang={lang} kind="image" compact onFiles={choose} />
      </div>
    );
  }

  const unitFactor = millimetersPer[custom.unit];
  const badWidth = readLength(custom.width, custom.unit, locale) === null;
  const badHeight = readLength(custom.height, custom.unit, locale) === null;

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <div className="grid w-full gap-2 sm:w-80">
            <Label htmlFor={`${id}-size`}>{t.size}</Label>
            <Select items={items} value={choice} onValueChange={(value: Choice | null) => value && chooseSize(value)}>
              <SelectTrigger id={`${id}-size`} className="w-full">
                <SelectValue className="min-w-0">{choiceLabel(choice)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value} label={item.label}>
                    {() => choiceLabel(item.value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {choice === "custom" && (
            <div className="flex items-end gap-3">
              <div className="grid gap-2">
                <Label htmlFor={`${id}-width`}>{t.width}</Label>
                <NumberField
                  id={`${id}-width`}
                  value={custom.width}
                  aria-invalid={badWidth || undefined}
                  onChange={(width) => changeCustom({ ...custom, width })}
                  className="w-24"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor={`${id}-height`}>{t.height}</Label>
                <NumberField
                  id={`${id}-height`}
                  value={custom.height}
                  aria-invalid={badHeight || undefined}
                  onChange={(height) => changeCustom({ ...custom, height })}
                  className="w-24"
                />
              </div>
              <SegmentedControl
                aria-label={t.unit}
                value={custom.unit}
                onValueChange={changeUnit}
                options={units.map((value) => ({ value, label: value }))}
              />
            </div>
          )}
          <div className="ml-auto">
            <FileDrop lang={lang} kind="image" compact onFiles={choose} />
          </div>
        </div>
        {choice === "custom" && (
          <p aria-live="polite" className="text-sm text-destructive tabular-nums">
            {size
              ? null
              : t.badSize(number(sideLimits.min / unitFactor), number(sideLimits.max / unitFactor), custom.unit)}
          </p>
        )}
      </div>
      <div className="grid gap-3">
        <PhotoCropper
          picture={{ id: picture.id, name: picture.file.name, url: url ?? undefined, preview: picture.preview }}
          label={t.cropper}
          selectionLabel={t.selection}
          ratio={ratio}
          crop={crop}
          onCropChange={changeCrop}
          overlay={
            oval && (
              <span
                aria-hidden
                className="pointer-events-none absolute rounded-[50%] border border-white/90 shadow-[0_0_0_1px_rgb(0_0_0/0.25)]"
                style={{
                  left: `${oval.x * 100}%`,
                  top: `${oval.y * 100}%`,
                  width: `${oval.width * 100}%`,
                  height: `${oval.height * 100}%`,
                }}
              />
            )
          }
        />
        {oval && <p className="text-sm text-muted-foreground">{t.guide}</p>}
      </div>
      <Outputs lang={lang} size={size} ready={ready} blurry={blurry} status={status} onDownload={download} />
    </div>
  );
}
