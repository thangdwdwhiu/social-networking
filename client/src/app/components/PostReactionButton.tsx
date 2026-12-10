"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { CSSProperties, PointerEvent } from "react";
import type { PostReaction } from "@/types/database";
import { POST_REACTIONS } from "@/util/postReactions";
import styles from "./PostReactionButton.module.css";

const HOLD_MS = 420;
const MOVE_TOLERANCE = 12;
const reactions = Object.keys(POST_REACTIONS) as PostReaction[];

interface PostReactionButtonProps {
  reaction: PostReaction | null;
  onChange: (reaction: PostReaction | null) => void;
  disabled?: boolean;
  className?: string;
  wrapperClassName?: string;
  style?: CSSProperties;
  count?: number;
}

export default function PostReactionButton({
  reaction, onChange, disabled, className, wrapperClassName, style, count,
}: PostReactionButtonProps) {
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstOption = useRef<HTMLButtonElement>(null);
  const holdTimer = useRef<number | undefined>(undefined);
  const pointerOrigin = useRef<{ x: number; y: number } | null>(null);
  const skipClick = useRef(false);
  const focusOptions = useRef(false);
  const pickerId = useId();
  const current = POST_REACTIONS[reaction ?? "LIKE"];

  useEffect(() => () => window.clearTimeout(holdTimer.current), []);

  useEffect(() => {
    if (!open) return;
    if (focusOptions.current) {
      firstOption.current?.focus();
      focusOptions.current = false;
    }
    const closeOutside = (event: globalThis.PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function cancelHold() {
    window.clearTimeout(holdTimer.current);
    holdTimer.current = undefined;
    pointerOrigin.current = null;
  }

  function startHold(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    skipClick.current = false;
    pointerOrigin.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = undefined;
      skipClick.current = true;
      setOpen(true);
    }, HOLD_MS);
  }

  function trackPointer(event: PointerEvent<HTMLButtonElement>) {
    const origin = pointerOrigin.current;
    if (holdTimer.current === undefined || !origin) return;
    if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > MOVE_TOLERANCE) {
      skipClick.current = true;
      cancelHold();
    }
  }

  function choose(choice: PostReaction) {
    setOpen(false);
    onChange(choice === reaction ? null : choice);
    trigger.current?.focus({ preventScroll: true });
  }

  function endHold(event: PointerEvent<HTMLButtonElement>) {
    cancelHold();
    if (!skipClick.current || !open) return;
    const option = document.elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLButtonElement>("button[data-reaction]");
    if (option && wrapper.current?.contains(option)) choose(option.dataset.reaction as PostReaction);
  }

  return (
    <div
      className={[styles.wrapper, wrapperClassName].filter(Boolean).join(" ")}
      ref={wrapper}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={[styles.trigger, className].filter(Boolean).join(" ")}
        style={style}
        disabled={disabled}
        title="Nhấn giữ để chọn cảm xúc"
        aria-expanded={open}
        aria-controls={open ? pickerId : undefined}
        aria-label={current.label + ". Nhấn giữ hoặc bấm phím mũi tên để chọn cảm xúc"}
        onPointerDown={startHold}
        onPointerMove={trackPointer}
        onPointerUp={endHold}
        onPointerCancel={cancelHold}
        onLostPointerCapture={cancelHold}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          if (open) firstOption.current?.focus();
          else {
            focusOptions.current = true;
            setOpen(true);
          }
        }}
        onClick={(event) => {
          if (event.detail > 0 && skipClick.current) {
            skipClick.current = false;
            return;
          }
          if (open) setOpen(false);
          else onChange(reaction ? null : "LIKE");
        }}
      >
        <span className="me-2" aria-hidden="true">{current.emoji}</span>
        {count !== undefined && count + " "}{current.label}
      </button>
      {open && (
        <div id={pickerId} className={styles.picker} role="group" aria-label="Chọn cảm xúc">
          {reactions.map((choice, index) => {
            const { emoji, label } = POST_REACTIONS[choice];
            return (
              <button
                key={choice}
                ref={index === 0 ? firstOption : undefined}
                type="button"
                className={styles.option}
                title={label}
                aria-label={label}
                aria-pressed={reaction === choice}
                data-reaction={choice}
                disabled={disabled}
                onClick={() => choose(choice)}
              >
                {emoji}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
