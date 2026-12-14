// Contract qualification uses scene cadence. JS submission completion jitter is
// useful instrumentation, but is not the interval between displayed scene updates.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const within = (distribution, limit) =>
  distribution?.samples > 0 &&
  Number.isFinite(distribution.p95) &&
  distribution.p95 <= limit + 0.0001;

export function assessPerformance(item) {
  const final = item.final;
  const mobile = item.profile.startsWith("mobile");
  const budgetMs = mobile ? 33.5 : 16.9;
  const retainedHeapDeltaBytes =
    item.retainedHeapAfter?.usedSize - item.retainedHeapBefore?.usedSize;
  const retainedHeapAllowanceBytes = Math.max(
    1048576,
    (item.retainedHeapBefore?.usedSize ?? NaN) * 0.05,
  );
  const checks = {
    complete: !item.failure && (item.errors?.length ?? 0) === 0 && !!final,
    sustained: item.measurementWallSeconds >= 300,
    p95SceneVsyncWithinBudget: within(final?.sceneVsyncMs, budgetMs),
    p95CPUWorkWithinBudget: within(final?.cpuWorkMs, budgetMs),
    p95GPUWorkWithinBudget:
      !final?.gpuRenderMs?.samples || within(final.gpuRenderMs, budgetMs),
    resolutionWithinCeiling:
      !!final?.resolution &&
      final.resolution[0] <= (mobile ? 1280 : 1920) &&
      final.resolution[1] <= (mobile ? 720 : 1080),
    retainedHeapWithinAllowance:
      Number.isFinite(retainedHeapDeltaBytes) &&
      retainedHeapDeltaBytes <= retainedHeapAllowanceBytes,
  };
  return {
    passed: Object.values(checks).every(Boolean),
    checks,
    budgetMs,
    measurementWallSeconds: item.measurementWallSeconds,
    sceneVsyncP95Ms: final?.sceneVsyncMs?.p95,
    cpuWorkP95Ms: final?.cpuWorkMs?.p95,
    gpuWorkP95Ms: final?.gpuRenderMs?.p95,
    retainedHeapDeltaBytes,
    retainedHeapAllowanceBytes,
    submissionP95Ms: final?.frameMs?.p95,
    note: "Scene-update interval is the frame gate. JS submission interval and bounded dynamic resource counts remain reported observations; neither is a separate contract failure.",
  };
}

// Separate, auditable qualification of raw receipts, without rewriting them.
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const args = process.argv.slice(2),
    output = args.pop();
  if (!args.length || !output)
    throw Error(
      "Usage: node scripts/perf-assessment.mjs RAW_REPORT [RAW_REPORT...] OUTPUT",
    );
  const sources = [],
    cases = [];
  let expectedCases = 0;
  for (const input of args) {
    const raw = await readFile(input),
      report = JSON.parse(raw);
    sources.push({
      path: input,
      sha256: createHash("sha256").update(raw).digest("hex"),
    });
    expectedCases += report.expectedCases ?? 12;
    cases.push(
      ...report.cases.map((item) => ({
        example: item.example,
        profile: item.profile,
        sourceReport: input,
        ...assessPerformance(item),
      })),
    );
  }
  const result = {
    date: new Date().toISOString(),
    sources,
    assessmentScriptSha256: createHash("sha256")
      .update(await readFile(new URL(import.meta.url)))
      .digest("hex"),
    expectedCases,
    cases,
    passed:
      cases.length === expectedCases &&
      new Set(cases.map((item) => `${item.example}/${item.profile}`)).size ===
        cases.length &&
      cases.every((item) => item.passed),
  };
  await writeFile(output, JSON.stringify(result, null, 2) + "\n");
  for (const item of cases)
    console.log(
      `${item.example} ${item.profile}: scene=${item.sceneVsyncP95Ms} ms heap=${item.retainedHeapDeltaBytes}/${item.retainedHeapAllowanceBytes} bytes passed=${item.passed}`,
    );
  if (!result.passed) process.exitCode = 1;
}
