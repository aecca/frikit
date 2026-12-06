import type { Lang } from "~/lib/paths";
import type { MediaProblem } from "./types";

type Kind = "video" | "audio";

type Texts = Record<"browser" | "unreadable", Record<Kind, string>> &
  Record<Exclude<MediaProblem, "browser" | "unreadable"> | "audioDropped", string>;

const texts: Record<Lang, Texts> = {
  es: {
    browser: {
      video: "Tu navegador no puede procesar videos. Usa Chrome, Edge o Safari actualizados.",
      audio: "Tu navegador no puede procesar audio. Usa Chrome, Edge o Safari actualizados.",
    },
    unreadable: {
      video: "No se puede leer este archivo. Prueba con MP4, MOV, WebM o MKV.",
      audio: "No se puede leer este archivo. Prueba con MP3, M4A, WAV, OGG, OPUS o FLAC.",
    },
    "no-video": "Este archivo no tiene video.",
    "no-audio": "Este archivo no tiene audio.",
    "video-codec": "Tu navegador no puede leer el video de este archivo.",
    "audio-codec": "Tu navegador no puede leer el audio de este archivo.",
    "cannot-encode": "Tu navegador no puede crear este formato.",
    "no-space": "No hay espacio suficiente en tu dispositivo.",
    offline: "Sin conexión. Conéctate y vuelve a intentarlo.",
    failed: "No se pudo procesar el archivo.",
    audioDropped: "Se quitó el audio: tu navegador no puede leerlo.",
  },
  pt: {
    browser: {
      video: "Seu navegador não consegue processar vídeos. Use o Chrome, o Edge ou o Safari atualizados.",
      audio: "Seu navegador não consegue processar áudio. Use o Chrome, o Edge ou o Safari atualizados.",
    },
    unreadable: {
      video: "Não é possível ler este arquivo. Tente com MP4, MOV, WebM ou MKV.",
      audio: "Não é possível ler este arquivo. Tente com MP3, M4A, WAV, OGG, OPUS ou FLAC.",
    },
    "no-video": "Este arquivo não tem vídeo.",
    "no-audio": "Este arquivo não tem áudio.",
    "video-codec": "Seu navegador não consegue ler o vídeo deste arquivo.",
    "audio-codec": "Seu navegador não consegue ler o áudio deste arquivo.",
    "cannot-encode": "Seu navegador não consegue criar este formato.",
    "no-space": "Não há espaço suficiente no seu dispositivo.",
    offline: "Sem conexão. Conecte-se e tente de novo.",
    failed: "Não foi possível processar o arquivo.",
    audioDropped: "O áudio foi removido: seu navegador não consegue lê-lo.",
  },
  en: {
    browser: {
      video: "Your browser cannot process video. Use an up-to-date Chrome, Edge or Safari.",
      audio: "Your browser cannot process audio. Use an up-to-date Chrome, Edge or Safari.",
    },
    unreadable: {
      video: "This file cannot be read. Try MP4, MOV, WebM or MKV.",
      audio: "This file cannot be read. Try MP3, M4A, WAV, OGG, OPUS or FLAC.",
    },
    "no-video": "This file has no video.",
    "no-audio": "This file has no audio.",
    "video-codec": "Your browser cannot read the video in this file.",
    "audio-codec": "Your browser cannot read the audio in this file.",
    "cannot-encode": "Your browser cannot create this format.",
    "no-space": "There is not enough space on your device.",
    offline: "You are offline. Connect and try again.",
    failed: "The file could not be processed.",
    audioDropped: "The audio was removed: your browser cannot read it.",
  },
};

export function mediaProblem(lang: Lang, problem: MediaProblem, kind: Kind) {
  const t = texts[lang];
  return problem === "browser" || problem === "unreadable" ? t[problem][kind] : t[problem];
}

export function audioDroppedNote(lang: Lang) {
  return texts[lang].audioDropped;
}
