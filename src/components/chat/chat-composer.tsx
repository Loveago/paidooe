"use client";

import * as React from "react";
import { Smile, Paperclip, Send, X, Loader2 } from "lucide-react";
import { useToast } from "@/components/toast";

const EMOJI_GROUPS = [
  "😀", "😃", "😄", "😁", "😊", "😇", "😉", "😍", "😘", "😂",
  "🤣", "😅", "🤔", "😢", "😭", "😤", "🙏", "👍", "👎", "👏",
  "🙌", "👌", "🤝", "✌️", "💪", "❤️", "💚", "💙", "🔥", "✨",
  "🎉", "✅", "❌", "⚠️", "⏳", "📞", "💬", "💰", "📦", "🚀",
];

const IMG_TOKEN_REGEX = /^\[\[IMG:(\/api\/chat\/media\/[a-zA-Z0-9._-]+)\]\]\n?/;

/** Formats a chat message preview for conversation lists (hides raw image tokens). */
export function formatChatPreview(text: string | null | undefined): string {
  if (!text) return "";
  if (IMG_TOKEN_REGEX.test(text)) {
    const caption = text.replace(IMG_TOKEN_REGEX, "").trim();
    return caption ? `📷 ${caption}` : "📷 Photo";
  }
  return text;
}

/** Renders a chat message body with inline image preview & preserved line breaks. */
export function ChatMessageBody({ text }: { text: string }) {
  const match = text.match(IMG_TOKEN_REGEX);
  const imageUrl = match?.[1] ?? null;
  const caption = imageUrl ? text.replace(IMG_TOKEN_REGEX, "") : text;

  return (
    <div className="space-y-1.5">
      {imageUrl && (
        <a
          href={imageUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block overflow-hidden rounded-lg border border-black/10 dark:border-white/10"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt="Chat attachment"
            className="max-h-56 w-auto max-w-full rounded-lg object-cover hover:opacity-95 transition"
            loading="lazy"
          />
        </a>
      )}
      {caption && (
        <p className="whitespace-pre-wrap break-words">{caption}</p>
      )}
    </div>
  );
}

export interface ChatComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (payload: string) => Promise<void> | void;
  onBack?: () => void;
  disabled?: boolean;
  placeholder?: string;
  sendLabel?: string;
  compact?: boolean;
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  onBack,
  disabled = false,
  placeholder = "Type your message…",
  sendLabel,
  compact = false,
}: ChatComposerProps) {
  const { toast } = useToast();
  const [emojiOpen, setEmojiOpen] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [attachmentUrl, setAttachmentUrl] = React.useState<string | null>(null);
  const fileRef = React.useRef<HTMLInputElement | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement | null>(null);
  const emojiContainerRef = React.useRef<HTMLDivElement | null>(null);

  // Close emoji picker on outside click
  React.useEffect(() => {
    if (!emojiOpen) return;
    const handler = (e: MouseEvent) => {
      if (
        emojiContainerRef.current &&
        !emojiContainerRef.current.contains(e.target as Node)
      ) {
        setEmojiOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [emojiOpen]);

  const uploadImage = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast("Only image files (JPG, PNG, WebP, GIF) are supported.", "error");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast("Image must be 5 MB or smaller.", "error");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/chat/upload", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) {
        toast(json.error || "Failed to upload image", "error");
        return;
      }
      setAttachmentUrl(json.url);
    } catch {
      toast("Upload failed. Please try again.", "error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(value + emoji);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + emoji + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const doSend = async () => {
    if (disabled || uploading) return;
    const trimmed = value.trim();
    if (!trimmed && !attachmentUrl) return;
    const finalPayload = attachmentUrl
      ? `[[IMG:${attachmentUrl}]]${trimmed ? `\n${trimmed}` : ""}`
      : trimmed;
    setEmojiOpen(false);
    setAttachmentUrl(null);
    await onSubmit(finalPayload);
  };

  const canSend = (value.trim().length > 0 || !!attachmentUrl) && !disabled && !uploading;

  return (
    <div className="relative shrink-0 border-t border-[#E2E8F0] bg-white dark:border-[#252B3B] dark:bg-[#11141D]">
      {/* Attachment Preview */}
      {attachmentUrl && (
        <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 dark:border-slate-800">
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attachmentUrl}
              alt="Preview"
              className="h-14 w-14 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
            />
            <button
              type="button"
              onClick={() => setAttachmentUrl(null)}
              className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white shadow hover:bg-rose-700 cursor-pointer"
              aria-label="Remove attachment"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Image ready to send
          </span>
        </div>
      )}

      {/* Textarea row */}
      <div className={compact ? "flex items-end gap-2 px-3 pt-2.5 pb-1" : "flex items-end gap-3 px-4 pt-3 pb-1"}>
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => {
            onChange(e.target.value);
            e.target.style.height = "auto";
            e.target.style.height = `${Math.min(e.target.scrollHeight, 104)}px`;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void doSend();
            }
          }}
          onPaste={(e) => {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of Array.from(items)) {
              if (item.type.startsWith("image/")) {
                const file = item.getAsFile();
                if (file) {
                  e.preventDefault();
                  void uploadImage(file);
                  break;
                }
              }
            }
          }}
          className="flex-1 resize-none bg-transparent text-xs leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] outline-none dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] max-h-[104px]"
        />
        <button
          type="button"
          onClick={() => void doSend()}
          disabled={!canSend}
          className={`flex shrink-0 items-center justify-center rounded-lg bg-[#4F46E5] text-white transition hover:bg-[#4338CA] dark:bg-[#6366F1] dark:hover:bg-[#4F46E5] disabled:opacity-40 cursor-pointer ${
            sendLabel ? "h-8.5 px-3.5 text-xs font-semibold gap-1.5" : "h-8 w-8"
          }`}
          aria-label="Send message"
        >
          {disabled || uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          {sendLabel && <span>{sendLabel}</span>}
        </button>
      </div>

      {/* Helper hint + Emoji / Attachment toolbar */}
      <div className="flex items-center justify-between px-3 pb-2 pt-0.5">
        <div className="flex items-center gap-1" ref={emojiContainerRef}>
          <div className="relative">
            <button
              type="button"
              onClick={() => setEmojiOpen((o) => !o)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer transition"
              title="Insert emoji"
              aria-label="Insert emoji"
            >
              <Smile className="h-4 w-4" />
            </button>
            {emojiOpen && (
              <div className="absolute bottom-9 left-0 z-50 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                <div className="grid grid-cols-8 gap-1">
                  {EMOJI_GROUPS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => insertEmoji(emoji)}
                      className="flex h-7 w-7 items-center justify-center rounded-md text-base hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={uploading || disabled}
            onClick={() => fileRef.current?.click()}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer transition disabled:opacity-50"
            title="Attach image"
            aria-label="Attach image"
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Paperclip className="h-4 w-4" />
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void uploadImage(file);
            }}
          />
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-400 dark:text-slate-500 select-none">
            Enter to send / Shift+Enter for new line
          </span>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer transition"
              title="Back to conversations"
            >
              ← Back
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
