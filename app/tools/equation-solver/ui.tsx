import { useMemo, useState } from "react";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Canvas, Panel, PanelGroup, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import {
  matrixAdd,
  matrixDeterminant,
  matrixInverse,
  matrixMultiply,
  matrixTrace,
  matrixTranspose,
  solveLinearSystem,
  solveQuadratic,
} from "./logic";

function MatrixDisplay({ matrix, locale }: { matrix: number[][]; locale: string }) {
  return (
    <div className="inline-grid gap-1.5 rounded-xl border bg-background p-3 font-mono text-sm tabular-nums" style={{ gridTemplateColumns: `repeat(${matrix[0]?.length ?? 1}, minmax(3.5rem, auto))` }}>
      {matrix.flatMap((row, r) =>
        row.map((val, c) => (
          <span key={`cell-${r}-${c}`} className="rounded bg-muted/60 px-2 py-1 text-right">
            {formatNumber(val, locale, 4)}
          </span>
        )),
      )}
    </div>
  );
}

export default function EquationSolver({ lang }: { lang: Lang }) {
  const texts = useMessages().tools["equation-solver"];
  const t = texts.ui;
  const locale = useNumberLocale(lang);
  const [tab, setTab] = useState<"quadratic" | "system" | "matrix">("quadratic");

  // Quadratic
  const [qa, setQa] = useState("1");
  const [qb, setQb] = useState("-5");
  const [qc, setQc] = useState("6");
  const quad = useMemo(() => solveQuadratic(Number(qa) || 0, Number(qb) || 0, Number(qc) || 0), [qa, qb, qc]);

  // Linear system 2x2 / 3x3
  const [sysSize, setSysSize] = useState<"2" | "3">("3");
  const [sysA, setSysA] = useState<string[][]>([
    ["2", "1", "-1"],
    ["-3", "-1", "2"],
    ["-2", "1", "2"],
  ]);
  const [sysB, setSysB] = useState<string[]>(["8", "-11", "-3"]);

  const nSys = Number(sysSize);
  const sysResult = useMemo(() => {
    const a = sysA.slice(0, nSys).map((row) => row.slice(0, nSys).map((v) => Number(v) || 0));
    const b = sysB.slice(0, nSys).map((v) => Number(v) || 0);
    return solveLinearSystem(a, b);
  }, [sysA, sysB, nSys]);

  // Matrices 2x2 / 3x3
  const [matSize, setMatSize] = useState<"2" | "3">("2");
  const [matOp, setMatOp] = useState<"inv" | "trans" | "mul" | "add" | "sub">("inv");
  const [matA, setMatA] = useState<string[][]>([
    ["4", "7", "0"],
    ["2", "6", "1"],
    ["1", "0", "3"],
  ]);
  const [matB, setMatB] = useState<string[][]>([
    ["1", "2", "0"],
    ["3", "4", "1"],
    ["0", "1", "2"],
  ]);

  const nMat = Number(matSize);
  const numA = useMemo(() => matA.slice(0, nMat).map((r) => r.slice(0, nMat).map((v) => Number(v) || 0)), [matA, nMat]);
  const numB = useMemo(() => matB.slice(0, nMat).map((r) => r.slice(0, nMat).map((v) => Number(v) || 0)), [matB, nMat]);

  const detA = useMemo(() => matrixDeterminant(numA), [numA]);
  const traceA = useMemo(() => matrixTrace(numA), [numA]);
  const matResult = useMemo(() => {
    if (matOp === "inv") return matrixInverse(numA);
    if (matOp === "trans") return matrixTranspose(numA);
    if (matOp === "mul") return matrixMultiply(numA, numB);
    if (matOp === "add") return matrixAdd(numA, numB, 1);
    return matrixAdd(numA, numB, -1);
  }, [numA, numB, matOp]);

  const varNames = ["x", "y", "z"];

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-5">
        <SegmentedControl
          aria-label={t.modeLabel}
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "quadratic", label: t.modes.quadratic },
            { value: "system", label: t.modes.system },
            { value: "matrix", label: t.modes.matrix },
          ]}
        />

        {tab === "quadratic" && (
          <div className="grid gap-4 rounded-xl border bg-card p-5">
            <p className="font-mono text-lg font-medium">
              ({qa || 0})x² + ({qb || 0})x + ({qc || 0}) = 0
            </p>
            {quad.kind === "twoReal" && (
              <div className="grid gap-3">
                <dl className="grid gap-3 sm:grid-cols-2 tabular-nums">
                  <div className="rounded-xl border bg-background p-4">
                    <dt className="text-xs text-muted-foreground">x₁</dt>
                    <dd className="mt-1 font-mono text-2xl font-semibold">{formatNumber(quad.x1, locale, 6)}</dd>
                  </div>
                  <div className="rounded-xl border bg-background p-4">
                    <dt className="text-xs text-muted-foreground">x₂</dt>
                    <dd className="mt-1 font-mono text-2xl font-semibold">{formatNumber(quad.x2, locale, 6)}</dd>
                  </div>
                </dl>
                <div className="grid gap-1 rounded-lg bg-muted/40 p-3.5 font-mono text-xs text-muted-foreground tabular-nums">
                  <span>Δ = b² − 4ac = {formatNumber(quad.discriminant, locale, 4)} &gt; 0</span>
                  <span>
                    {t.vertexLabel}: ({formatNumber(quad.vertexX, locale, 4)}, {formatNumber(quad.vertexY, locale, 4)})
                  </span>
                </div>
              </div>
            )}
            {quad.kind === "oneReal" && (
              <div className="grid gap-2">
                <div className="rounded-xl border bg-background p-4">
                  <span className="text-xs text-muted-foreground">{t.doubleRoot}</span>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">x = {formatNumber(quad.x, locale, 6)}</p>
                </div>
                <p className="font-mono text-xs text-muted-foreground">Δ = 0</p>
              </div>
            )}
            {quad.kind === "complex" && (
              <div className="grid gap-3">
                <div className="rounded-xl border bg-background p-4 font-mono text-lg font-semibold tabular-nums">
                  x₁,₂ = {formatNumber(quad.real, locale, 4)} ± {formatNumber(quad.imag, locale, 4)}i
                </div>
                <p className="font-mono text-xs text-muted-foreground">Δ = {formatNumber(quad.discriminant, locale, 4)} &lt; 0 ({t.complexRoots})</p>
              </div>
            )}
            {quad.kind === "linear" && (
              <div className="rounded-xl border bg-background p-4 font-mono text-2xl font-semibold tabular-nums">
                x = {formatNumber(quad.x, locale, 6)}
              </div>
            )}
            {quad.kind === "degenerate" && (
              <p className="text-sm text-muted-foreground">{quad.infinite ? t.infiniteSolutions : t.noSolution}</p>
            )}
          </div>
        )}

        {tab === "system" && (
          <div className="grid gap-4 rounded-xl border bg-card p-5">
            <div className="grid gap-2.5">
              {Array.from({ length: nSys }, (_, r) => (
                <div key={`eq-${r}`} className="flex flex-wrap items-center gap-1.5">
                  {Array.from({ length: nSys }, (_, c) => (
                    <div key={`c-${r}-${c}`} className="flex items-center gap-1">
                      {c > 0 && <span className="text-muted-foreground">+</span>}
                      <Input
                        value={sysA[r][c]}
                        onChange={(e) =>
                          setSysA((prev) => prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? e.target.value : v)) : row)))
                        }
                        className="h-9 w-16 text-right font-mono text-sm"
                      />
                      <span className="font-mono text-sm font-medium">{varNames[c]}</span>
                    </div>
                  ))}
                  <span className="px-1 font-mono">=</span>
                  <Input
                    value={sysB[r]}
                    onChange={(e) => setSysB((prev) => prev.map((v, ri) => (ri === r ? e.target.value : v)))}
                    className="h-9 w-20 text-right font-mono text-sm"
                  />
                </div>
              ))}
            </div>

            {sysResult.status === "unique" ? (
              <div className="grid gap-2 border-t pt-4">
                <div className="flex flex-wrap gap-3">
                  {sysResult.solution.map((val, i) => (
                    <div key={`sol-${i}`} className="rounded-xl border bg-background px-4 py-2.5 font-mono text-lg font-semibold tabular-nums">
                      {varNames[i]} = {formatNumber(val, locale, 6)}
                    </div>
                  ))}
                </div>
                <p className="font-mono text-xs text-muted-foreground">det(A) = {formatNumber(sysResult.determinant, locale, 4)}</p>
              </div>
            ) : (
              <p className="border-t pt-3 text-sm text-destructive">{t.singularSystem}</p>
            )}
          </div>
        )}

        {tab === "matrix" && (
          <div className="grid gap-4 rounded-xl border bg-card p-5">
            <div className="flex flex-wrap gap-6">
              <div className="grid gap-2">
                <span className="text-xs font-semibold text-muted-foreground">{t.matrixALabel}</span>
                <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${nMat}, 4.5rem)` }}>
                  {Array.from({ length: nMat }, (_, r) =>
                    Array.from({ length: nMat }, (_, c) => (
                      <Input
                        key={`a-${r}-${c}`}
                        value={matA[r][c]}
                        onChange={(e) =>
                          setMatA((prev) => prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? e.target.value : v)) : row)))
                        }
                        className="h-9 text-right font-mono text-sm"
                      />
                    )),
                  )}
                </div>
              </div>

              {(matOp === "mul" || matOp === "add" || matOp === "sub") && (
                <div className="grid gap-2">
                  <span className="text-xs font-semibold text-muted-foreground">{t.matrixBLabel}</span>
                  <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${nMat}, 4.5rem)` }}>
                    {Array.from({ length: nMat }, (_, r) =>
                      Array.from({ length: nMat }, (_, c) => (
                        <Input
                          key={`b-${r}-${c}`}
                          value={matB[r][c]}
                          onChange={(e) =>
                            setMatB((prev) => prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === c ? e.target.value : v)) : row)))
                          }
                          className="h-9 text-right font-mono text-sm"
                        />
                      )),
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="grid gap-3 border-t pt-4">
              <div className="flex flex-wrap gap-4 font-mono text-xs text-muted-foreground tabular-nums">
                <span>det(A) = {formatNumber(detA, locale, 4)}</span>
                <span>tr(A) = {formatNumber(traceA, locale, 4)}</span>
              </div>
              {matResult ? (
                <MatrixDisplay matrix={matResult} locale={locale} />
              ) : (
                <p className="text-sm text-destructive">{t.notInvertible}</p>
              )}
            </div>
          </div>
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        {tab === "quadratic" && (
          <PanelGroup label={t.coeffsLabel}>
            <div className="grid gap-2.5">
              <div className="grid gap-1">
                <Label className="font-mono text-xs">a (x²)</Label>
                <Input value={qa} onChange={(e) => setQa(e.target.value)} className="font-mono" />
              </div>
              <div className="grid gap-1">
                <Label className="font-mono text-xs">b (x)</Label>
                <Input value={qb} onChange={(e) => setQb(e.target.value)} className="font-mono" />
              </div>
              <div className="grid gap-1">
                <Label className="font-mono text-xs">c</Label>
                <Input value={qc} onChange={(e) => setQc(e.target.value)} className="font-mono" />
              </div>
            </div>
          </PanelGroup>
        )}

        {tab === "system" && (
          <PanelGroup label={t.sizeLabel}>
            <SegmentedControl
              aria-label={t.sizeLabel}
              value={sysSize}
              onValueChange={setSysSize}
              options={[
                { value: "2", label: "2 × 2" },
                { value: "3", label: "3 × 3" },
              ]}
            />
          </PanelGroup>
        )}

        {tab === "matrix" && (
          <>
            <PanelGroup label={t.sizeLabel}>
              <SegmentedControl
                aria-label={t.sizeLabel}
                value={matSize}
                onValueChange={setMatSize}
                options={[
                  { value: "2", label: "2 × 2" },
                  { value: "3", label: "3 × 3" },
                ]}
              />
            </PanelGroup>
            <PanelGroup label={t.operationLabel}>
              <SegmentedControl
                aria-label={t.operationLabel}
                value={matOp}
                onValueChange={setMatOp}
                options={[
                  { value: "inv", label: "A⁻¹" },
                  { value: "trans", label: "Aᵀ" },
                  { value: "mul", label: "A×B" },
                  { value: "add", label: "A+B" },
                  { value: "sub", label: "A−B" },
                ]}
              />
            </PanelGroup>
          </>
        )}
      </Panel>
    </Workspace>
  );
}
