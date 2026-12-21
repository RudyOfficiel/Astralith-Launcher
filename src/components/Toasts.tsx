import { CheckCircle2, Info, TriangleAlert } from "lucide-react";

import { cn } from "../lib/cn";

export interface Toast {
  id: number;
  message: string;
  tone: "success" | "info" | "error";
}

/** Messages courts affichés en bas de la fenêtre. */
export function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex flex-col items-center gap-2 px-6"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role="status"
          className={cn(
            "animate-toast-in flex max-w-xl items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-[13.5px] font-medium shadow-2xl backdrop-blur-xl",
            toast.tone === "success" &&
              "border-ember-400/35 bg-night-900/92 text-ember-100",
            toast.tone === "info" &&
              "border-white/15 bg-night-900/92 text-white/85",
            toast.tone === "error" &&
              "border-red-400/35 bg-[#2a0f1c]/95 text-red-100",
          )}
        >
          {toast.tone === "success" && (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-ember-300" />
          )}
          {toast.tone === "info" && (
            <Info className="h-4 w-4 shrink-0 text-white/60" />
          )}
          {toast.tone === "error" && (
            <TriangleAlert className="h-4 w-4 shrink-0 text-red-300" />
          )}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}
