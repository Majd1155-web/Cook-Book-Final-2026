"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { clearCoachHistory } from "@/lib/actions";
import { IconSparkle, IconTrash } from "./Icons";

export interface CoachMsg {
  id: string;
  role: string;
  content: string;
}

const SUGGESTIONS = [
  "How does this week's plan look for my goal?",
  "I need more protein — what should I change?",
  "Build me a high-fiber day from our recipes",
  "Is my sodium too high lately?",
];

export default function CoachChat({ initialMessages, disclaimer }: { initialMessages: CoachMsg[]; disclaimer: string }) {
  const [messages, setMessages] = useState<CoachMsg[]>(initialMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const bottomRef = useRef<HTMLDivElement>(null);
  let tempId = useRef(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, busy]);

  async function send(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setInput("");
    setError(null);
    setMessages((m) => [...m, { id: `t${tempId.current++}`, role: "user", content: clean }]);
    setBusy(true);
    try {
      const res = await fetch("/api/ai/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Something went wrong");
      setMessages((m) => [...m, { id: `t${tempId.current++}`, role: "assistant", content: data.reply }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card flex max-h-[70vh] min-h-[380px] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-line-soft bg-olive-wash/50 px-5 py-3">
        <h3 className="flex items-center gap-2 font-display text-lg font-semibold">
          <IconSparkle size={16} className="text-olive-deep" /> Your nutrition coach
        </h3>
        {messages.length > 0 && (
          <button
            className="flex items-center gap-1 text-xs text-ink-faint transition-colors hover:text-terracotta"
            onClick={() => startTransition(async () => { await clearCoachHistory(); setMessages([]); })}
          >
            <IconTrash size={12} /> Clear
          </button>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-5">
        {messages.length === 0 && (
          <div className="space-y-3">
            <p className="text-sm leading-relaxed text-ink-soft">
              I can see your targets, this week's planned meals, and what you've been cooking —
              ask me anything about eating well from your own kitchen.
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="chip hover:bg-olive hover:text-cream transition-colors" onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <p
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[14px] leading-relaxed ${
                m.role === "user"
                  ? "rounded-br-md bg-terracotta text-cream shadow-warm"
                  : "rounded-tl-md border border-line-soft bg-paper shadow-warm"
              }`}
            >
              {m.content}
            </p>
          </div>
        ))}
        {busy && (
          <p className="w-fit animate-pulse rounded-2xl rounded-tl-md border border-line-soft bg-paper px-4 py-2.5 text-sm text-ink-faint">
            thinking…
          </p>
        )}
        {error && <p className="text-sm text-terracotta-deep">{error}</p>}
        <div ref={bottomRef} />
      </div>

      <form
        className="flex gap-2 border-t border-line-soft p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          className="input flex-1"
          placeholder="Ask about your week, protein, meal ideas…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={busy}
        />
        <button className="btn-primary !px-5" disabled={busy || !input.trim()}>
          Send
        </button>
      </form>
      <p className="border-t border-line-soft bg-paper-deep/40 px-4 py-2 text-[10px] leading-snug text-ink-faint">
        {disclaimer}
      </p>
    </div>
  );
}
