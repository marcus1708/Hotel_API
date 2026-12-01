import { useEffect, useRef, useSyncExternalStore } from "react";

type Notification = { id: number; message: string };
let queue: Notification[] = [];
let nextId = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

export function apiMessage(data: unknown): string | undefined {
  if (!data || typeof data !== "object" || !("message" in data)) return undefined;
  const message = (data as { message?: unknown }).message;
  return typeof message === "string" && message.trim() ? message : undefined;
}

export function errorMessage(error: unknown): string | undefined {
  return apiMessage((error as { response?: { data?: unknown } })?.response?.data);
}

export function notify(message: string) {
  queue = [...queue, { id: ++nextId, message }];
  emit();
}

export function dismissNotification() {
  queue = queue.slice(1);
  emit();
}

export function clearNotifications() {
  queue = [];
  emit();
}

export function useNotification() {
  const current = useSyncExternalStore(
    listener => { listeners.add(listener); return () => listeners.delete(listener); },
    () => queue[0],
    () => undefined
  );
  const button = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!current) return;
    if (!previousFocus.current) previousFocus.current = document.activeElement as HTMLElement | null;
    button.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); dismissNotification(); }
      if (event.key === "Tab") { event.preventDefault(); button.current?.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [current]);
  useEffect(() => {
    if (!current && previousFocus.current) {
      const target = previousFocus.current.isConnected ? previousFocus.current : document.querySelector<HTMLElement>("main h1, .login-card h1");
      if (target) { if (!previousFocus.current.isConnected) target.tabIndex = -1; target.focus(); }
      previousFocus.current = null;
    }
  }, [current]);
  return { current, button };
}
