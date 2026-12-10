import type { ComponentProps, JSX } from "react";
import { cn } from "cn";
import * as glyph from "~/lib/glyphs";
import type { Glyph } from "~/lib/glyphs";

export type IconProps = ComponentProps<"svg">;

export type IconComponent = (props: IconProps) => JSX.Element;

function icon(paths: Glyph, turn = 0): IconComponent {
  return function Icon(props: IconProps) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden={props["aria-label"] ? undefined : true}
        {...props}
      >
        {paths.map((path, index) => (
          <path key={index} {...path} transform={turn ? `rotate(${turn} 12 12)` : undefined} />
        ))}
      </svg>
    );
  };
}

function spinner(): IconComponent {
  return function Spinner({ className, ...props }: IconProps) {
    return (
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" aria-hidden className={cn("spinner", className)} {...props}>
        <circle cx="12" cy="1.32" r="1.32" fill="currentColor" />
      </svg>
    );
  };
}

export const AlertTriangleIcon = /*#__PURE__*/ icon(glyph.warning);
export const AlignCenterIcon = /*#__PURE__*/ icon(glyph.textAlignCenter);
export const AlignLeftIcon = /*#__PURE__*/ icon(glyph.textAlignLeft);
export const AlignRightIcon = /*#__PURE__*/ icon(glyph.textAlignRight);
export const ArrowDownIcon = /*#__PURE__*/ icon(glyph.arrowDown);
export const ArrowLeftBoldIcon = /*#__PURE__*/ icon(glyph.arrowLeftBold);
export const ArrowLeftIcon = /*#__PURE__*/ icon(glyph.arrowLeft);
export const ArrowLeftRightIcon = /*#__PURE__*/ icon(glyph.arrowsLeftRight);
export const ArrowRightIcon = /*#__PURE__*/ icon(glyph.arrowRight);
export const ArrowUpDownIcon = /*#__PURE__*/ icon(glyph.arrowsDownUp);
export const ArrowUpIcon = /*#__PURE__*/ icon(glyph.arrowUp);
export const ArrowUpRightIcon = /*#__PURE__*/ icon(glyph.arrowUpRight);
export const AudioLinesIcon = /*#__PURE__*/ icon(glyph.waveform);
export const BackspaceIcon = /*#__PURE__*/ icon(glyph.backspace);
export const BarcodeIcon = /*#__PURE__*/ icon(glyph.barcode);
export const BoldIcon = /*#__PURE__*/ icon(glyph.textB);
export const BotIcon = /*#__PURE__*/ icon(glyph.robot);
export const CalculatorIcon = /*#__PURE__*/ icon(glyph.calculator);
export const CalendarIcon = /*#__PURE__*/ icon(glyph.calendarBlank);
export const CameraIcon = /*#__PURE__*/ icon(glyph.camera);
export const CameraOffIcon = /*#__PURE__*/ icon(glyph.cameraSlash);
export const CaptionsIcon = /*#__PURE__*/ icon(glyph.subtitles);
export const CheckBoldIcon = /*#__PURE__*/ icon(glyph.checkBold);
export const CheckCircle2Icon = /*#__PURE__*/ icon(glyph.checkCircle);
export const CheckIcon = /*#__PURE__*/ icon(glyph.check);
export const ChevronDownIcon = /*#__PURE__*/ icon(glyph.caretDown);
export const ChevronLeftIcon = /*#__PURE__*/ icon(glyph.caretLeft);
export const ChevronRightIcon = /*#__PURE__*/ icon(glyph.caretRight);
export const ChevronsLeftRightIcon = /*#__PURE__*/ icon(glyph.arrowsHorizontal);
export const ChevronsUpDownIcon = /*#__PURE__*/ icon(glyph.caretUpDown);
export const CircleFillIcon = /*#__PURE__*/ icon(glyph.circleFill);
export const CircleIcon = /*#__PURE__*/ icon(glyph.circle);
export const ClockIcon = /*#__PURE__*/ icon(glyph.clock);
export const CodeIcon = /*#__PURE__*/ icon(glyph.code);
export const CoffeeIcon = /*#__PURE__*/ icon(glyph.coffee);
export const CopyIcon = /*#__PURE__*/ icon(glyph.copy);
export const DatabaseIcon = /*#__PURE__*/ icon(glyph.database);
export const DownloadIcon = /*#__PURE__*/ icon(glyph.downloadSimple);
export const EraserIcon = /*#__PURE__*/ icon(glyph.eraser);
export const ExternalLinkIcon = /*#__PURE__*/ icon(glyph.arrowSquareOut);
export const EyeIcon = /*#__PURE__*/ icon(glyph.eye);
export const EyeOffIcon = /*#__PURE__*/ icon(glyph.eyeSlash);
export const FileBracesIcon = /*#__PURE__*/ icon(glyph.fileCode);
export const FileCheckIcon = /*#__PURE__*/ icon(glyph.sealCheck);
export const FileCodeIcon = /*#__PURE__*/ icon(glyph.fileCode);
export const FileIcon = /*#__PURE__*/ icon(glyph.file);
export const FileImageIcon = /*#__PURE__*/ icon(glyph.fileImage);
export const FileMusicIcon = /*#__PURE__*/ icon(glyph.fileAudio);
export const FilePlus2Icon = /*#__PURE__*/ icon(glyph.filePlus);
export const FileScanIcon = /*#__PURE__*/ icon(glyph.fileMagnifyingGlass);
export const FileSpreadsheetIcon = /*#__PURE__*/ icon(glyph.fileXls);
export const FileTextIcon = /*#__PURE__*/ icon(glyph.fileText);
export const FileType2Icon = /*#__PURE__*/ icon(glyph.fileDoc);
export const FileUpIcon = /*#__PURE__*/ icon(glyph.fileArrowUp);
export const FileVideoCameraIcon = /*#__PURE__*/ icon(glyph.fileVideo);
export const FileWarningIcon = /*#__PURE__*/ icon(glyph.fileX);
export const FilmIcon = /*#__PURE__*/ icon(glyph.filmStrip);
export const FlagIcon = /*#__PURE__*/ icon(glyph.flag);
export const FlipHorizontalIcon = /*#__PURE__*/ icon(glyph.flipHorizontal);
export const FlipVerticalIcon = /*#__PURE__*/ icon(glyph.flipVertical);
export const FolderArchiveIcon = /*#__PURE__*/ icon(glyph.fileZip);
export const FolderIcon = /*#__PURE__*/ icon(glyph.folder);
export const FolderOpenIcon = /*#__PURE__*/ icon(glyph.folderOpen);
export const FormMarksIcon = /*#__PURE__*/ icon(glyph.checkSquareOffset);
export const GlobeIcon = /*#__PURE__*/ icon(glyph.globe);
export const GripVerticalIcon = /*#__PURE__*/ icon(glyph.dotsSixVertical);
export const HighlighterIcon = /*#__PURE__*/ icon(glyph.highlighter);
export const HistoryIcon = /*#__PURE__*/ icon(glyph.clockCounterClockwise);
export const HouseIcon = /*#__PURE__*/ icon(glyph.house);
export const IdCardIcon = /*#__PURE__*/ icon(glyph.identificationCard);
export const ImageIcon = /*#__PURE__*/ icon(glyph.image);
export const ImageOffIcon = /*#__PURE__*/ icon(glyph.imageBroken);
export const ImagePlayIcon = /*#__PURE__*/ icon(glyph.gif);
export const ImagePlusIcon = /*#__PURE__*/ icon(glyph.imageSquare);
export const ImageUpIcon = /*#__PURE__*/ icon(glyph.uploadSimple);
export const ItalicIcon = /*#__PURE__*/ icon(glyph.textItalic);
export const KeyboardIcon = /*#__PURE__*/ icon(glyph.keyboard);
export const LineSegmentIcon = /*#__PURE__*/ icon(glyph.lineSegment);
export const ListRestartIcon = /*#__PURE__*/ icon(glyph.arrowCounterClockwise);
export const LoaderCircleIcon = /*#__PURE__*/ spinner();
export const LockIcon = /*#__PURE__*/ icon(glyph.lockSimple);
export const LockKeyholeIcon = /*#__PURE__*/ icon(glyph.lockSimple);
export const LockOpenIcon = /*#__PURE__*/ icon(glyph.lockSimpleOpen);
export const Maximize2Icon = /*#__PURE__*/ icon(glyph.arrowsOutSimple);
export const MapIcon = /*#__PURE__*/ icon(glyph.mapTrifold);
export const MenuIcon = /*#__PURE__*/ icon(glyph.list);
export const MessageCircleIcon = /*#__PURE__*/ icon(glyph.chatCircle);
export const MicIcon = /*#__PURE__*/ icon(glyph.microphone);
export const MinusIcon = /*#__PURE__*/ icon(glyph.minus);
export const MonitorIcon = /*#__PURE__*/ icon(glyph.monitor);
export const MoonIcon = /*#__PURE__*/ icon(glyph.moon);
export const MousePointer2Icon = /*#__PURE__*/ icon(glyph.cursor);
export const PanelLeftIcon = /*#__PURE__*/ icon(glyph.sidebarSimple);
export const PaperclipIcon = /*#__PURE__*/ icon(glyph.paperclip);
export const PauseIcon = /*#__PURE__*/ icon(glyph.pause);
export const PenToolIcon = /*#__PURE__*/ icon(glyph.penNib);
export const PlayFillIcon = /*#__PURE__*/ icon(glyph.playFill);
export const PlayIcon = /*#__PURE__*/ icon(glyph.play);
export const PlusIcon = /*#__PURE__*/ icon(glyph.plus);
export const PrinterIcon = /*#__PURE__*/ icon(glyph.printer);
export const QrCodeIcon = /*#__PURE__*/ icon(glyph.qrCode);
export const ReceiptTextIcon = /*#__PURE__*/ icon(glyph.receipt);
export const RectangleHorizontalIcon = /*#__PURE__*/ icon(glyph.rectangle);
export const RectangleVerticalIcon = /*#__PURE__*/ icon(glyph.rectangle, 90);
export const Redo2Icon = /*#__PURE__*/ icon(glyph.arrowUUpRight);
export const RefreshCwIcon = /*#__PURE__*/ icon(glyph.arrowsClockwise);
export const ReplaceIcon = /*#__PURE__*/ icon(glyph.swap);
export const RotateCcwIcon = /*#__PURE__*/ icon(glyph.arrowCounterClockwise);
export const RotateCcwSquareIcon = /*#__PURE__*/ icon(glyph.arrowArcLeft);
export const RotateCwBoldIcon = /*#__PURE__*/ icon(glyph.arrowClockwiseBold);
export const RotateCwIcon = /*#__PURE__*/ icon(glyph.arrowClockwise);
export const RotateCwSquareIcon = /*#__PURE__*/ icon(glyph.arrowArcRight);
export const ScaleIcon = /*#__PURE__*/ icon(glyph.scales);
export const ScanFaceIcon = /*#__PURE__*/ icon(glyph.userFocus);
export const ScanLineIcon = /*#__PURE__*/ icon(glyph.scan);
export const ScissorsIcon = /*#__PURE__*/ icon(glyph.scissors);
export const SearchIcon = /*#__PURE__*/ icon(glyph.magnifyingGlass);
export const SettingsIcon = /*#__PURE__*/ icon(glyph.settings);
export const ShapesIcon = /*#__PURE__*/ icon(glyph.shapes);
export const ShareIcon = /*#__PURE__*/ icon(glyph.shareNetwork);
export const SignatureIcon = /*#__PURE__*/ icon(glyph.signature);
export const SmartphoneIcon = /*#__PURE__*/ icon(glyph.deviceMobile);
export const SquareIcon = /*#__PURE__*/ icon(glyph.square);
export const StarFillIcon = /*#__PURE__*/ icon(glyph.starFill);
export const StarIcon = /*#__PURE__*/ icon(glyph.star);
export const StopFillIcon = /*#__PURE__*/ icon(glyph.stopFill);
export const SunIcon = /*#__PURE__*/ icon(glyph.sun);
export const TableIcon = /*#__PURE__*/ icon(glyph.table);
export const TagsIcon = /*#__PURE__*/ icon(glyph.tag);
export const TextCursorInputIcon = /*#__PURE__*/ icon(glyph.cursorText);
export const ThumbsDownIcon = /*#__PURE__*/ icon(glyph.thumbsDown);
export const ThumbsUpIcon = /*#__PURE__*/ icon(glyph.thumbsUp);
export const Trash2Icon = /*#__PURE__*/ icon(glyph.trash);
export const TypeIcon = /*#__PURE__*/ icon(glyph.textT);
export const Undo2Icon = /*#__PURE__*/ icon(glyph.arrowUUpLeft);
export const UploadIcon = /*#__PURE__*/ icon(glyph.uploadSimple);
export const UserIcon = /*#__PURE__*/ icon(glyph.user);
export const Volume2Icon = /*#__PURE__*/ icon(glyph.speakerHigh);
export const VolumeXIcon = /*#__PURE__*/ icon(glyph.speakerSlash);
export const WifiOffIcon = /*#__PURE__*/ icon(glyph.wifiSlash);
export const XBoldIcon = /*#__PURE__*/ icon(glyph.xBold);
export const XCircleIcon = /*#__PURE__*/ icon(glyph.xCircle);
export const XIcon = /*#__PURE__*/ icon(glyph.x);
export const ZoomInIcon = /*#__PURE__*/ icon(glyph.magnifyingGlassPlus);
export const ZoomOutIcon = /*#__PURE__*/ icon(glyph.magnifyingGlassMinus);
