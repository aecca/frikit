import { AudioBatch } from "~/components/audio-batch";
import type { Lang } from "~/lib/paths";

export default function VideoToMp3({ lang }: { lang: Lang }) {
  return <AudioBatch lang={lang} kind="video" />;
}
