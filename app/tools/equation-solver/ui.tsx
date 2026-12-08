import { useMemo, useState } from "react";
import { LinkButton } from "~/components/link-button";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { useMessages } from "~/i18n/context";
import { useLinkState } from "~/lib/link-state";
import { formatNumber, useNumberLocale } from "~/lib/numbers";
import type { Lang } from "~/lib/paths";
import { type Grid, linkFields, linkValues, type Operation, type Size, solverFrom, start, type Tab, usesB } from "./link";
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
    <div
      className="inline-grid gap-1.5 font-mono text-sm tabular-nums"
      style={{ gridTemplateColumns: `repeat(${matrix[0]?.length ?? 1}, minmax(4rem, auto))` }}
    >
      {matrix.flatMap((row, r) =>
        row.map((val, c) => (
          <span key={`cell-${r}-${c}`} className="rounded-md bg-muted/60 px-2.5 py-1.5 text-right">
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
  const [tab, setTab] = useState<Tab>(start.tab);

  const [qa, setQa] = useState(start.qa);
  const [qb, setQb] = useState(start.qb);
  const [qc, setQc] = useState(start.qc);
  const quad = useMemo(() => solveQuadratic(Number(qa) || 0, Number(qb) || 0, Number(qc) || 0), [qa, qb, qc]);

  const [sysSize, setSysSize] = useState<Size>(start.sysSize);
  const [sysA, setSysA] = useState<Grid>(start.sysA);
  const [sysB, setSysB] = useState<string[]>(start.sysB);

  const nSys = Number(sysSize);
  const sysResult = useMemo(() => {
    const a = sysA.slice(0, nSys).map((row) => row.slice(0, nSys).map((v) => Number(v) || 0));
    const b = sysB.slice(0, nSys).map((v) => Number(v) || 0);
    return solveLinearSystem(a, b);
  }, [sysA, sysB, nSys]);

  const [matSize, setMatSize] = useState<Size>(start.matSize);
  const [matOp, setMatOp] = useState<Operation>(start.matOp);
  const [matA, setMatA] = useState<Grid>(start.matA);
  const [matB, setMatB] = useState<Grid>(start.matB);
  const link = useLinkState({
    lang,
    fields: linkFields,
    values: linkValues({ tab, qa, qb, qc, sysSize, sysA, sysB, matSize, matOp, matA, matB }),
    defaults: linkValues(start),
    apply: (found) => {
      const next = solverFrom(found);
      setTab(next.tab);
      setQa(next.qa);
      setQb(next.qb);
      setQc(next.qc);
      setSysSize(next.sysSize);
      setSysA(next.sysA);
      setSysB(next.sysB);
      setMatSize(next.matSize);
      setMatOp(next.matOp);
      setMatA(next.matA);
      setMatB(next.matB);
    },
  });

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
    <div className="grid gap-8">
      <div>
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
      </div>

      {tab === "quadratic" && (
        <div className="grid gap-10 md:grid-cols-2 md:gap-12">
          <div className="grid content-start gap-5">
            <p className="font-mono text-base text-muted-foreground">
              ({qa || 0})x² + ({qb || 0})x + ({qc || 0}) = 0
            </p>
            <div className="grid grid-cols-3 gap-3">
              <div className="grid gap-2">
                <Label className="font-mono">a (x²)</Label>
                <Input value={qa} onChange={(e) => setQa(e.target.value)} className="font-mono" />
              </div>
              <div className="grid gap-2">
                <Label className="font-mono">b (x)</Label>
                <Input value={qb} onChange={(e) => setQb(e.target.value)} className="font-mono" />
              </div>
              <div className="grid gap-2">
                <Label className="font-mono">c</Label>
                <Input value={qc} onChange={(e) => setQc(e.target.value)} className="font-mono" />
              </div>
            </div>
          </div>

          <div className="grid content-start gap-5 self-start rounded-xl border bg-card p-5 sm:p-6">
            {quad.kind === "twoReal" && (
              <>
                <div className="grid grid-cols-2 gap-4 tabular-nums">
                  <div className="grid gap-1">
                    <span className="text-sm text-muted-foreground">x₁</span>
                    <output className="font-mono text-3xl font-semibold tracking-tight">{formatNumber(quad.x1, locale, 6)}</output>
                  </div>
                  <div className="grid gap-1">
                    <span className="text-sm text-muted-foreground">x₂</span>
                    <output className="font-mono text-3xl font-semibold tracking-tight">{formatNumber(quad.x2, locale, 6)}</output>
                  </div>
                </div>
                <dl className="grid gap-2 border-t pt-4 font-mono text-xs text-muted-foreground tabular-nums">
                  <div className="flex justify-between gap-4">
                    <dt>Δ = b² − 4ac</dt>
                    <dd className="text-foreground">{formatNumber(quad.discriminant, locale, 4)}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt>{t.vertexLabel}</dt>
                    <dd className="text-foreground">
                      ({formatNumber(quad.vertexX, locale, 4)}, {formatNumber(quad.vertexY, locale, 4)})
                    </dd>
                  </div>
                </dl>
              </>
            )}
            {quad.kind === "oneReal" && (
              <div className="grid gap-1 tabular-nums">
                <span className="text-sm text-muted-foreground">{t.doubleRoot}</span>
                <output className="font-mono text-3xl font-semibold tracking-tight">x = {formatNumber(quad.x, locale, 6)}</output>
                <p className="pt-2 font-mono text-xs text-muted-foreground">Δ = 0</p>
              </div>
            )}
            {quad.kind === "complex" && (
              <div className="grid gap-1 tabular-nums">
                <span className="text-sm text-muted-foreground">{t.complexRoots}</span>
                <output className="font-mono text-2xl font-semibold tracking-tight">
                  x₁,₂ = {formatNumber(quad.real, locale, 4)} ± {formatNumber(quad.imag, locale, 4)}i
                </output>
                <p className="pt-2 font-mono text-xs text-muted-foreground">Δ = {formatNumber(quad.discriminant, locale, 4)}</p>
              </div>
            )}
            {quad.kind === "linear" && (
              <output className="font-mono text-3xl font-semibold tracking-tight tabular-nums">
                x = {formatNumber(quad.x, locale, 6)}
              </output>
            )}
            {quad.kind === "degenerate" && (
              <p className="text-sm text-muted-foreground">{quad.infinite ? t.infiniteSolutions : t.noSolution}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <LinkButton link={link} />
            </div>
          </div>
        </div>
      )}

      {tab === "system" && (
        <div className="grid gap-10 md:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] md:gap-12">
          <div className="grid content-start gap-5">
            <div>
              <SegmentedControl
                aria-label={t.sizeLabel}
                value={sysSize}
                onValueChange={setSysSize}
                options={[
                  { value: "2", label: "2 × 2" },
                  { value: "3", label: "3 × 3" },
                ]}
              />
            </div>

            <div className="grid gap-3">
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
                  <span className="px-1 font-mono text-muted-foreground">=</span>
                  <Input
                    value={sysB[r]}
                    onChange={(e) => setSysB((prev) => prev.map((v, ri) => (ri === r ? e.target.value : v)))}
                    className="h-9 w-20 text-right font-mono text-sm"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="grid content-start gap-4 self-start rounded-xl border bg-card p-5 sm:p-6">
            {sysResult.status === "unique" ? (
              <>
                <dl className="grid gap-2.5 font-mono text-lg font-semibold tabular-nums">
                  {sysResult.solution.map((val, i) => (
                    <div key={`sol-${i}`} className="flex items-baseline justify-between gap-4">
                      <dt className="text-muted-foreground">{varNames[i]}</dt>
                      <dd>{formatNumber(val, locale, 6)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="border-t pt-3 font-mono text-xs text-muted-foreground tabular-nums">
                  det(A) = {formatNumber(sysResult.determinant, locale, 4)}
                </p>
              </>
            ) : (
              <p className="text-sm text-destructive">{t.singularSystem}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <LinkButton link={link} />
            </div>
          </div>
        </div>
      )}

      {tab === "matrix" && (
        <div className="grid gap-10 md:grid-cols-2 md:gap-12">
          <div className="grid content-start gap-5">
            <div className="flex flex-wrap items-center gap-3">
              <SegmentedControl
                aria-label={t.sizeLabel}
                value={matSize}
                onValueChange={setMatSize}
                options={[
                  { value: "2", label: "2 × 2" },
                  { value: "3", label: "3 × 3" },
                ]}
              />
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
            </div>

            <div className="flex flex-wrap gap-6">
              <div className="grid gap-2">
                <Label className="text-xs font-medium text-muted-foreground">{t.matrixALabel}</Label>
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

              {usesB(matOp) && (
                <div className="grid gap-2">
                  <Label className="text-xs font-medium text-muted-foreground">{t.matrixBLabel}</Label>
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
          </div>

          <div className="grid content-start gap-4 self-start rounded-xl border bg-card p-5 sm:p-6">
            {matResult ? (
              <MatrixDisplay matrix={matResult} locale={locale} />
            ) : (
              <p className="text-sm text-destructive">{t.notInvertible}</p>
            )}
            <div className="flex flex-wrap gap-5 border-t pt-3 font-mono text-xs text-muted-foreground tabular-nums">
              <span>det(A) = {formatNumber(detA, locale, 4)}</span>
              <span>tr(A) = {formatNumber(traceA, locale, 4)}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <LinkButton link={link} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
