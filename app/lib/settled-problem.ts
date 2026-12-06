import { useEffect, useState } from "react";

export function useSettledProblem(problem: boolean, text: string) {
  const [settledText, setSettledText] = useState<string | null>(null);
  useEffect(() => {
    if (!problem) return;
    const timer = setTimeout(() => setSettledText(text), 700);
    return () => clearTimeout(timer);
  }, [problem, text]);
  return problem && settledText === text;
}
