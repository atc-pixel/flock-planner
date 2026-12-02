"use client";

import React from "react";
import type { Cell, ParsedSlip, Row } from "./types";
import { parseCell } from "./utils";

type RowKey = keyof Omit<Row, "level">;

const inputCls = "w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm tabular-nums";
const show = (v: Cell) => (v === "-" ? "" : String(v));

export default function FloorEntryTable({
  slip,
  onCell,
  onBack,
}: {
  slip: ParsedSlip;
  onCell: (level: number, key: RowKey, value: Cell) => void;
  onBack: (key: "dirty" | "broken", value: Cell) => void;
}) {
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-[11px] font-semibold text-slate-600">
          <th className="py-1 pr-2 w-14">Kat</th>
          <th className="py-1 px-1">Sağlam</th>
          <th className="py-1 px-1">Kirli</th>
          <th className="py-1 px-1">Kırık</th>
        </tr>
      </thead>
      <tbody>
        {slip.rows.map((r) => (
          <tr key={r.level} className="border-t border-slate-100">
            <td className="py-1 pr-2 font-semibold text-slate-800 whitespace-nowrap">{r.level}. Kat</td>
            {(["solid", "dirty", "broken"] as RowKey[]).map((k) => (
              <td key={k} className="py-1 px-1">
                <input
                  value={show(r[k])}
                  onChange={(e) => onCell(r.level, k, parseCell(e.target.value))}
                  className={inputCls}
                  inputMode="numeric"
                  placeholder="-"
                />
              </td>
            ))}
          </tr>
        ))}
        <tr className="border-t border-slate-200 bg-slate-50">
          <td className="py-1 pr-2 font-semibold text-slate-800">Arka</td>
          <td className="py-1 px-1 text-center text-slate-400">—</td>
          {(["dirty", "broken"] as const).map((k) => (
            <td key={k} className="py-1 px-1">
              <input
                value={show(slip.back[k])}
                onChange={(e) => onBack(k, parseCell(e.target.value))}
                className={inputCls}
                inputMode="numeric"
                placeholder="-"
              />
            </td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}
