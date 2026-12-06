type Mood = "curious" | "happy";

let calm: ReturnType<typeof setTimeout> | undefined;

function setMood(mood: Mood | null) {
  if (typeof document === "undefined") return;
  clearTimeout(calm);
  const root = document.documentElement;
  if (mood) root.dataset.pet = mood;
  else delete root.dataset.pet;
}

export function cheer() {
  setMood("happy");
  calm = setTimeout(() => setMood(null), 900);
}

export function watchDrags() {
  let depth = 0;
  const carriesFiles = (event: DragEvent) => event.dataTransfer?.types.includes("Files") ?? false;

  function enter(event: DragEvent) {
    if (!carriesFiles(event)) return;
    depth += 1;
    if (depth === 1 && document.documentElement.dataset.pet !== "happy") setMood("curious");
  }

  function leave(event: DragEvent) {
    if (!carriesFiles(event)) return;
    depth = Math.max(0, depth - 1);
    if (depth === 0 && document.documentElement.dataset.pet === "curious") setMood(null);
  }

  function end() {
    depth = 0;
    if (document.documentElement.dataset.pet === "curious") setMood(null);
  }

  window.addEventListener("dragenter", enter);
  window.addEventListener("dragleave", leave);
  window.addEventListener("drop", end);
  window.addEventListener("dragend", end);
  return () => {
    window.removeEventListener("dragenter", enter);
    window.removeEventListener("dragleave", leave);
    window.removeEventListener("drop", end);
    window.removeEventListener("dragend", end);
  };
}
