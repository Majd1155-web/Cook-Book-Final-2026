"use client";

import { useRef, useState, useTransition } from "react";
import { addComment, deleteComment } from "@/lib/actions";
import { timeAgo } from "@/lib/format";
import { IconTrash } from "./Icons";

export interface CommentData {
  id: string;
  body: string;
  createdAt: string; // ISO
  user: { id: string; name: string };
}

export default function Comments({
  recipeId,
  comments,
  currentUserId,
}: {
  recipeId: string;
  comments: CommentData[];
  currentUserId: string;
}) {
  const [body, setBody] = useState("");
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <section>
      <h2 className="mb-4 font-display text-2xl font-semibold tracking-tight">
        Kitchen notes
        {comments.length > 0 && (
          <span className="ml-2 align-middle text-sm font-normal text-ink-faint">
            {comments.length}
          </span>
        )}
      </h2>

      <ul className="space-y-3">
        {comments.map((c) => (
          <li key={c.id} className="card group p-4">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm">
                <span className="font-semibold">{c.user.name}</span>{" "}
                <span className="text-xs text-ink-faint">{timeAgo(new Date(c.createdAt))}</span>
              </p>
              {c.user.id === currentUserId && (
                <button
                  className="text-ink-faint opacity-0 transition-all hover:text-terracotta group-hover:opacity-100"
                  title="Delete note"
                  onClick={() => startTransition(() => deleteComment(c.id))}
                >
                  <IconTrash size={14} />
                </button>
              )}
            </div>
            <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed">{c.body}</p>
          </li>
        ))}
      </ul>

      <form
        ref={formRef}
        className="mt-4 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const text = body.trim();
          if (!text) return;
          startTransition(async () => {
            await addComment(recipeId, text);
            setBody("");
          });
        }}
      >
        <textarea
          className="input min-h-[52px] flex-1 resize-y"
          placeholder="“Used smoked paprika — even better.”"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={2}
        />
        <button type="submit" className="btn-primary" disabled={pending || !body.trim()}>
          {pending ? "…" : "Post"}
        </button>
      </form>
    </section>
  );
}
