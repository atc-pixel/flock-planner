"use client";

import React from "react";
import type { Cell, ParsedSlip, Row } from "./types";
import { deriveDaily, parseCell } from "./utils";
import { floorTotals } from "./preview";

type RowKey = keyof Omit<Row, "level">;

const inputCls = "w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-sm tabular-nums";
const show = (v: Cell) => (v === "-" ? "" : String(v));
const fmt = (n: number) => n.toLocaleString("tr-TR");

export default function FloorEntryTable({
  slip,
  onCell,
  onBack,
}: {
  slip: ParsedSlip;
  onCell: (level: number, key: RowKey, value: Cell) => void;
  onBack: (key: "dirty" | "broken", value: Cell) => void;
}) {
  const totals = new Map(floorTotals(slip).map((t) => [t.level, t]));
  const sum = floorTotals(slip).reduce((a, t) => a + (t.total ?? 0), 0);
  const dayTotal = deriveDaily(slip).eggCount;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-[11px] font-semibold text-slate-600">
          <th className="py-1 pr-2 w-14">Kat</th>
          <th className="py-1 px-1">Sağlam</th>
          <th className="py-1 px-1">Kirli</th>
          <th className="py-1 px-1">Kırık</th>
          <th className="py-1 pl-2 text-right w-28">Kat toplamı</th>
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
            <FloorTotalCell t={totals.get(r.level)} />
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
          <td className="py-1 pl-2 text-right text-[11px] text-slate-400">ayıklanan</td>
        </tr>
        <tr className="border-t-2 border-slate-300">
          <td colSpan={4} className="py-1.5 pr-2 text-right text-xs font-semibold text-slate-600">Katlar toplamı</td>
          <td className="py-1.5 pl-2 text-right font-bold tabular-nums text-slate-900">
            {sum > 0 ? fmt(sum) : "-"}
            {sum !== dayTotal && <div className="text-[10px] font-semibold text-red-600">Günlük toplam: {fmt(dayTotal)}</div>}
          </td>
        </tr>
      </tbody>
    </table>
  );
}

function FloorTotalCell({ t }: { t?: ReturnType<typeof floorTotals>[number] }) {
  if (!t || t.total === null) return <td className="py-1 pl-2 text-right text-slate-400">-</td>;
  return (
    <td className="py-1 pl-2 text-right tabular-nums" title={`Sağlam ${fmt(t.solid)} + (kirli + kırık) × 30`}>
      <span className="font-semibold text-slate-800">{fmt(t.total)}</span>
      {t.belowAbove && <div className="text-[10px] font-semibold text-red-600">üst kattan küçük</div>}
    </td>
  );
}
