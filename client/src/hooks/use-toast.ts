import { useState, useEffect, useCallback } from "react";

export interface Toast {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "destructive";
}

type ToastListener = (toasts: Toast[]) => void;

let toasts: Toast[] = [];
const listeners: Set<ToastListener> = new Set();

function notify() {
  listeners.forEach(l => l([...toasts]));
}

export function toast(t: Omit<Toast, "id">) {
  const id = Math.random().toString(36).slice(2);
  toasts = [...toasts, { ...t, id }];
  notify();
  setTimeout(() => {
    toasts = toasts.filter(x => x.id !== id);
    notify();
  }, 4000);
}

export function useToast() {
  const [currentToasts, setCurrentToasts] = useState<Toast[]>([...toasts]);

  useEffect(() => {
    const listener: ToastListener = (updated) => setCurrentToasts(updated);
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, []);

  const toastFn = useCallback((t: Omit<Toast, "id">) => toast(t), []);

  return { toast: toastFn, toasts: currentToasts };
}
