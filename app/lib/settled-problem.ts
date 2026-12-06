import { useEffect, useState } from "react";

export function useSettledProblem(problem: boolean, text: string) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!problem) {
      setShown(false);
      return;
    }
    if (shown) return;
    const timer = setTimeout(() => setShown(true), 700);
    return () => clearTimeout(timer);
  }, [problem, text]);
  return problem && shown;
}
