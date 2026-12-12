import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, MessageSquare, RefreshCw, X } from "lucide-react";
import { apiRequest } from "../lib/queryClient";

interface AccessLinkResponse {
  url: string;
  expiresAt: string;
  expiresInMinutes: number;
  recipientName: string;
  recipientEmail: string;
  organizationName: string;
  message: string;
}

interface AccessLinkModalProps {
  target: { userId?: string; employeeId?: string; name: string } | null;
  onClose: () => void;
}

export function AccessLinkModal({ target, onClose }: AccessLinkModalProps) {
  const [data, setData] = useState<AccessLinkResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"link" | "message" | null>(null);

  const generate = async () => {
    if (!target) return;
    setLoading(true);
    setError(null);
    setCopied(null);
    try {
      const response = await apiRequest("/api/auth/magic-link", {
        method: "POST",
        body: JSON.stringify({
          userId: target.userId,
          employeeId: target.employeeId,
        }),
      });
      setData(response);
    } catch (err: any) {
      setError(err?.message || "Failed to generate 1-click access link");
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (target) {
      generate();
    } else {
      setData(null);
      setError(null);
      setCopied(null);
    }
  }, [target?.userId, target?.employeeId]);

  if (!target) return null;

  const copyText = async (text: string, kind: "link" | "message") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(prev => (prev === kind ? null : prev)), 2500);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(kind);
      setTimeout(() => setCopied(prev => (prev === kind ? null : prev)), 2500);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
      data-testid="modal-access-link"
    >
      <div
        className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-teal-800" />
            <div>
              <h2 className="text-lg font-semibold text-gray-900">1-Click Access Link</h2>
              <p className="text-sm text-gray-500">For {target.name}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1 rounded"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading && (
          <div className="py-8 text-center text-sm text-gray-500">
            Generating 1-click access link...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-sm text-red-700 mb-4">
            {error}
          </div>
        )}

        {!loading && data && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              This single-use link signs <strong>{data.recipientName}</strong> ({data.recipientEmail}) straight into{" "}
              <strong>{data.organizationName}</strong> and expires in {data.expiresInMinutes} minutes.
            </p>

            <div>
              <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
                1-Click Link
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={data.url}
                  className="w-full rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-xs text-gray-700 font-mono"
                  data-testid="input-access-link-url"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button
                  type="button"
                  onClick={() => copyText(data.url, "link")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 whitespace-nowrap"
                  data-testid="button-copy-access-link"
                >
                  {copied === "link" ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                  {copied === "link" ? "Copied" : "Copy Link"}
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={() => copyText(data.message, "message")}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-teal-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-950"
                data-testid="button-copy-message-instructions"
              >
                {copied === "message" ? <Check className="h-4 w-4" /> : <MessageSquare className="h-4 w-4" />}
                {copied === "message" ? "Message Copied!" : "Copy Message with Instructions"}
              </button>
              <button
                type="button"
                onClick={generate}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                title="Generate a fresh link"
              >
                <RefreshCw className="h-4 w-4" />
                New Link
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
