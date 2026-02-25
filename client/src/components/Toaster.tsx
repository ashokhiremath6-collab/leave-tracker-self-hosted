import { useToast } from "../hooks/use-toast";

export function Toaster() {
  const { toasts } = useToast();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full">
      {toasts.map(t => (
        <div
          key={t.id}
          className={`rounded-lg shadow-lg px-4 py-3 text-white text-sm transition-all ${
            t.variant === "destructive" ? "bg-red-600" : "bg-gray-900"
          }`}
        >
          <p className="font-semibold">{t.title}</p>
          {t.description && <p className="mt-0.5 text-white/80">{t.description}</p>}
        </div>
      ))}
    </div>
  );
}
