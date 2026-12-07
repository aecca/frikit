import { cn } from "cn";
import { useMemo } from "react";
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from "~/components/icons";
import { keyed } from "~/lib/keys";
import { useVisibleRows } from "~/lib/visible-rows";

export type TableCell = string | number | null | undefined;

export type TableSort = { column: number; direction: "asc" | "desc" } | null;

const rowHeight = 33;
const numberText = /^\s*-?\d+(?:[.,]\d+)?\s*$/;

function numericColumns(width: number, rows: readonly (readonly TableCell[])[]) {
  const sample = rows.slice(0, 500);
  return Array.from({ length: width }, (_, column) => {
    let seen = false;
    for (const row of sample) {
      const value = row[column];
      if (value === null || value === undefined || value === "") continue;
      if (typeof value !== "number" && !numberText.test(value)) return false;
      seen = true;
    }
    return seen;
  });
}

function SortMark({ direction }: { direction: "asc" | "desc" | null }) {
  if (direction === "asc") return <ArrowUpIcon className="size-3.5 shrink-0 text-brand" />;
  if (direction === "desc") return <ArrowDownIcon className="size-3.5 shrink-0 text-brand" />;
  return <ArrowUpDownIcon className="size-3.5 shrink-0 text-muted-foreground/50" />;
}

export function DataTable({
  headers,
  rows,
  numeric: numericOverride,
  label,
  empty,
  sort,
  onSort,
  className,
}: {
  headers: readonly string[];
  rows: readonly (readonly TableCell[])[];
  numeric?: readonly boolean[];
  label: string;
  empty?: string;
  sort?: TableSort;
  onSort?: (column: number) => void;
  className?: string;
}) {
  const { ref, start, end, before, after } = useVisibleRows<HTMLDivElement>(rows.length, rowHeight);
  const detected = useMemo(() => (numericOverride ? null : numericColumns(headers.length, rows)), [numericOverride, headers.length, rows]);
  const numeric = numericOverride ?? detected ?? [];
  const columns = keyed(headers, (header) => header);

  return (
    <div
      ref={ref}
      role="region"
      aria-label={label}
      tabIndex={0}
      className={cn("overflow-auto rounded-xl border bg-card outline-none focus-visible:ring-3 focus-visible:ring-ring/20", className)}
    >
      <table className="w-full border-separate border-spacing-0 text-left text-sm">
        <thead className="sticky top-0 z-10">
          <tr>
            <th scope="col" className="sticky left-0 z-[1] h-9 w-12 border-r border-b bg-side px-2.5 text-right text-xs font-medium text-muted-foreground tabular-nums">
              #
            </th>
            {columns.map(({ key, item: header }, column) => {
              const direction = sort?.column === column ? sort.direction : null;
              return (
                <th
                  key={key}
                  scope="col"
                  aria-sort={direction === "asc" ? "ascending" : direction === "desc" ? "descending" : undefined}
                  className={cn("h-9 border-r border-b bg-side px-3 font-medium whitespace-nowrap last:border-r-0", numeric[column] && "text-right")}
                >
                  {onSort ? (
                    <button
                      type="button"
                      onClick={() => onSort(column)}
                      className={cn("flex w-full items-center gap-1.5 whitespace-nowrap hover:text-brand", numeric[column] && "flex-row-reverse")}
                    >
                      <span className="truncate">{header}</span>
                      <SortMark direction={direction} />
                    </button>
                  ) : (
                    header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={headers.length + 1} className="px-4 py-8 text-center text-muted-foreground">
                {empty}
              </td>
            </tr>
          )}
          {before > 0 && <tr aria-hidden style={{ height: before }} />}
          {rows.slice(start, end).map((row, offset) => {
            const index = start + offset;
            const last = index === rows.length - 1;
            return (
              <tr key={index} className="group/row hover:bg-muted/40">
                <td className={cn("sticky left-0 h-[33px] border-r bg-card px-2.5 text-right text-xs text-muted-foreground tabular-nums group-hover/row:bg-[color-mix(in_oklch,var(--muted)_40%,var(--card))]", !last && "border-b")}>
                  {index + 1}
                </td>
                {columns.map(({ key }, column) => {
                  const value = row[column];
                  const text = value === null || value === undefined ? "" : String(value);
                  return (
                    <td
                      key={key}
                      title={text.length > 40 ? text : undefined}
                      className={cn(
                        "h-[33px] max-w-72 truncate border-r px-3 whitespace-nowrap last:border-r-0",
                        !last && "border-b",
                        numeric[column] && "text-right tabular-nums",
                      )}
                    >
                      {text}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          {after > 0 && <tr aria-hidden style={{ height: after }} />}
        </tbody>
      </table>
    </div>
  );
}
