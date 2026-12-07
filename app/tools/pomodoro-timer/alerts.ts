export type Permission = NotificationPermission | "unsupported";

export type Notice = { title: string; body: string };

let audio: AudioContext | null = null;

export function prepareSound() {
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return;
  try {
    audio ??= new Context();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    audio = null;
  }
}

export function chime() {
  prepareSound();
  if (!audio) return;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((frequency, index) => {
    if (!audio) return;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    const start = audio.currentTime + 0.05 + index * 0.16;
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.exponentialRampToValueAtTime(0.2, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.6);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.65);
  });
}

export function notificationPermission(): Permission {
  return typeof Notification === "undefined" ? "unsupported" : Notification.permission;
}

export async function askNotifications(): Promise<Permission> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function notify(notice: Notice) {
  if (notificationPermission() !== "granted") return false;
  const options: NotificationOptions = { body: notice.body, tag: "frikit-pomodoro", icon: "/icons/icon-192.png" };
  try {
    const shown = new Notification(notice.title, options);
    shown.onclick = () => {
      window.focus();
      shown.close();
    };
    return true;
  } catch {
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (!registration) return false;
      await registration.showNotification(notice.title, options);
      return true;
    } catch {
      return false;
    }
  }
}

export function startTicker(every: number, tick: () => void) {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "pomodoro-ticker" });
    worker.addEventListener("message", tick);
    worker.postMessage(every);
  } catch {
    worker = null;
  }
  const fallback = worker ? undefined : window.setInterval(tick, every);
  const wake = () => tick();
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("focus", wake);
  return () => {
    worker?.terminate();
    window.clearInterval(fallback);
    document.removeEventListener("visibilitychange", wake);
    window.removeEventListener("focus", wake);
  };
}
