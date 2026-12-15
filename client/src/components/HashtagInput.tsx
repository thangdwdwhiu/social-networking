"use client";

import React, { useState } from "react";

interface HashtagInputProps {
  value: string[];
  onChange: (tags: string[]) => void;
  disabled?: boolean;
  maxTags?: number;
}

const normalizeTag = (raw: string) =>
  raw.trim().replace(/^#+/, "").toLowerCase();

export default function HashtagInput({
  value,
  onChange,
  disabled = false,
  maxTags = 10,
}: HashtagInputProps) {
  const [draft, setDraft] = useState("");

  const addTags = (raw: string) => {
    const incoming = raw
      .split(/[,\s]+/)
      .map(normalizeTag)
      .filter(tag => tag.length > 0)
      .map(tag => tag.replace(/[^\p{L}\p{N}_]/gu, ""))
      .filter(tag => tag.length > 0)
      .map(tag => tag.slice(0, 50));
    if (incoming.length === 0) return;
    const next = [...value];
    for (const tag of incoming) {
      if (next.length >= maxTags) break;
      if (!next.includes(tag)) next.push(tag);
    }
    onChange(next);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === "," || event.key === " ") {
      if (!draft.trim()) return;
      event.preventDefault();
      addTags(draft);
      setDraft("");
    } else if (event.key === "Backspace" && !draft && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  const handleBlur = () => {
    if (draft.trim()) {
      addTags(draft);
      setDraft("");
    }
  };

  const removeTag = (tag: string) => onChange(value.filter(item => item !== tag));

  return (
    <div className="mb-1">
      <label className="form-label fw-semibold small mb-1">
        <i className="bi bi-hash me-1"></i>
        Hashtag
      </label>
      <div
        className="d-flex flex-wrap align-items-center gap-1 form-control"
        style={{ minHeight: 42, cursor: "text" }}
      >
        {value.map(tag => (
          <span
            key={tag}
            className="badge rounded-pill text-primary bg-primary-subtle d-inline-flex align-items-center gap-1"
            style={{ fontWeight: 600 }}
          >
            #{tag}
            <button
              type="button"
              className="btn btn-sm p-0 border-0 text-primary lh-1"
              style={{ fontSize: "0.9rem", lineHeight: 1 }}
              onClick={() => removeTag(tag)}
              disabled={disabled}
              aria-label={`Xóa hashtag ${tag}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          className="border-0 flex-grow-1"
          style={{ outline: "none", minWidth: 120, background: "transparent", fontSize: "0.9rem" }}
          placeholder={value.length === 0 ? "Nhập hashtag rồi nhấn Enter..." : "Thêm hashtag..."}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          disabled={disabled || value.length >= maxTags}
          aria-label="Nhập hashtag"
        />
      </div>
      <small className="text-muted">Tối đa {maxTags} hashtag, nhấn Enter để thêm.</small>
    </div>
  );
}
