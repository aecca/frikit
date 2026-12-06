import { AudioBatch } from "~/components/audio-batch";
import type { Lang } from "~/lib/paths";

export default function AudioConvert({ lang }: { lang: Lang }) {
  return <AudioBatch lang={lang} kind="audio" />;
}
