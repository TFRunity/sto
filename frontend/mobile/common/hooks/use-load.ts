import { useCallback, useEffect, useRef, useState } from "react";
import { sessionErrorMessage } from "../api/controller";

type LoadState<T> =
  | { status: "loading" }
  | { status: "ready"; data: T; refreshing?: boolean; refreshFailed?: boolean }
  | { status: "error"; error: unknown };

export function useLoad<T>(
  load: (signal: AbortSignal) => Promise<T>,
  onSessionEnd: (message: string) => void,
) {
  const [state, setState] = useState<LoadState<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState({ number: 0, keepData: false });
  const previousLoad = useRef(load);

  const reload = useCallback(() => {
    setState({ status: "loading" });
    setAttempt((value) => ({ number: value.number + 1, keepData: false }));
  }, []);

  const refresh = useCallback(() => {
    setAttempt((value) => ({ number: value.number + 1, keepData: true }));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // Keep an existing list mounted during refresh. A different loader can
    // represent another scope or resource, so its previous data must be cleared.
    const keepData = attempt.keepData && load === previousLoad.current;
    previousLoad.current = load;
    setState((current) => keepData && current.status === "ready"
      ? { ...current, refreshing: true, refreshFailed: false }
      : { status: "loading" });

    void load(controller.signal).then((data) => {
      if (!controller.signal.aborted) setState({ status: "ready", data });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      const sessionError = sessionErrorMessage(error);
      if (sessionError) return onSessionEnd(sessionError);
      setState((current) => keepData && current.status === "ready"
        ? { ...current, refreshing: false, refreshFailed: true }
        : { status: "error", error });
    });

    return () => controller.abort();
  }, [attempt, load, onSessionEnd]);

  return { state, reload, refresh };
}
