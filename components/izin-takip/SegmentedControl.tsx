"use client";

import React from "react";
import type { SegmentedView } from "./types";

const TABS: Array<{ key: SegmentedView; label: string }> = [
  { key: "puantaj", label: "Puantaj" },
  { key: "personel", label: "Personel" },
  { key: "rapor", label: "Özet/Rapor" },
];

export function SegmentedControl({
  value,
  onChange,
}: {
  value: SegmentedView;
  onChange: (v: SegmentedView) => void;
}) {
  const idx = Math.max(0, TABS.findIndex((t) => t.key === value));

  return (
    <div className="relative inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
      <div
        className="absolute top-1 bottom-1 left-1 rounded-lg bg-slate-900 transition-transform duration-200 ease-out"
        style={{
          width: `calc((100% - 8px) / ${TABS.length})`,
          transform: `translateX(${idx * 100}%)`,
        }}
      />

      {TABS.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            onClick={() => onChange(t.key)}
            className={[
              "relative z-10 px-4 py-2 text-xs font-extrabold rounded-lg transition-colors",
              "min-w-[120px]",
              active ? "text-white" : "text-slate-600 hover:text-slate-900",
            ].join(" ")}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

