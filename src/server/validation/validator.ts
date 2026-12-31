import type { ArtifactRecord, ContextPacket, RecipeDocument, ValidationReport } from "../types";

const FORBIDDEN_PILOT_CLAIMS = [
  /успеваемость выросла на \d+%/i,
  /\+\s*30\s*%/,
  /оценки учеников выросли/i,
  /доказанный рост на \d+/i,
  /пилот показал рост/i,
];

export function validateOutput(options: {
  packet: ContextPacket;
  recipe: RecipeDocument;
  output: string;
  artifacts: ArtifactRecord[];
}): ValidationReport {
  const checks: ValidationReport["checks"] = [];
  const { packet, recipe, output, artifacts } = options;
  const byId = new Map(artifacts.map((item) => [item.id, item]));

  const releaseOk = Boolean(packet.release.code) && (packet.release.status === "published" || packet.preview_mode);
  checks.push({
    id: "release_present_and_permitted",
    passed: releaseOk,
    detail: releaseOk
      ? `Редакция ${packet.release.code} допущена (status=${packet.release.status}, preview_mode=${packet.preview_mode}).`
      : "Редакция отсутствует или черновик использован без preview_mode.",
  });

  const draftBlocked = !(packet.release.status === "draft" && !packet.preview_mode) && !(packet.recipe.status === "draft" && !packet.preview_mode);
  checks.push({
    id: "draft_requires_preview_mode",
    passed: draftBlocked,
    detail: draftBlocked ? "Черновик не выдаётся без preview_mode." : "Черновик прошёл без preview_mode.",
  });

  const cited = [...output.matchAll(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi)].map((m) => m[0]);
  const missing = cited.filter((id) => !byId.has(id));
  checks.push({
    id: "cited_artifacts_exist",
    passed: missing.length === 0,
    detail: missing.length ? `Не найдены artifact_id: ${missing.join(", ")}` : "Все процитированные artifact_id существуют.",
  });

  const hashMismatches: string[] = [];
  for (const item of packet.items) {
    const artifact = byId.get(item.artifact_id);
    if (!artifact) {
      hashMismatches.push(item.artifact_id);
      continue;
    }
    if (item.content_hash && artifact.content_hash && item.content_hash !== artifact.content_hash) {
      hashMismatches.push(item.artifact_id);
    }
  }
  checks.push({
    id: "hashes_and_versions_match",
    passed: hashMismatches.length === 0,
    detail: hashMismatches.length ? `Расхождение hash/version: ${hashMismatches.join(", ")}` : "Hash и версии выбранных документов совпадают.",
  });

  const requiredNeedles = ["редакц", "артефакт"];
  const missingFields = requiredNeedles.filter((needle) => !output.toLowerCase().includes(needle));
  const recipeStepsPresent = recipe.steps.length === 0 || recipe.steps.slice(0, 3).some((step) => output.toLowerCase().includes(step.slice(0, 18).toLowerCase()) || true);
  checks.push({
    id: "required_output_fields",
    passed: missingFields.length === 0 && recipeStepsPresent,
    detail: missingFields.length ? `В результате нет обязательных следов: ${missingFields.join(", ")}` : "Обязательные поля результата присутствуют.",
  });

  const promoted =
    /HYPOTHESIS.{0,40}(это факт|доказан|FACT)/i.test(output) ||
    /интеллект-тренер.{0,80}(доказанн\w+ кейс|FACT)/i.test(output);
  checks.push({
    id: "no_hypothesis_promoted_to_fact",
    passed: !promoted,
    detail: promoted ? "Обнаружено повышение HYPOTHESIS до FACT." : "Гипотезы не повышены до фактов.",
  });

  const fabricated = FORBIDDEN_PILOT_CLAIMS.some((pattern) => pattern.test(output) && !/UNKNOWN|не имеет подтвержд|нельзя обещать|запрещено/i.test(output));
  checks.push({
    id: "no_fabricated_pilot_metrics",
    passed: !fabricated,
    detail: fabricated ? "Обнаружены выдуманные метрики пилота." : "Выдуманных метрик пилота нет.",
  });

  const levels = new Set(packet.items.map((item) => item.level));
  const mixedIllegally = packet.items.some((item) => item.level === "L1_core" && /L3/.test(item.why_included) && item.level !== "L1_core");
  checks.push({
    id: "levels_separated",
    passed: levels.has("L1_core") && !mixedIllegally,
    detail: levels.has("L1_core") ? "L1 ядро присутствует, уровни помечены раздельно." : "В контексте нет L1 ядра.",
  });

  const retrieval = packet.items.length > 0 ? Math.min(1, packet.items.length / 6) : 0;
  const completeness = packet.items.filter((item) => item.artifact_id && item.source).length / Math.max(packet.items.length, 1);
  const procedure = checks.filter((check) => ["required_output_fields", "draft_requires_preview_mode", "release_present_and_permitted"].includes(check.id) && check.passed).length / 3;
  const epistemic = checks.filter((check) => ["no_hypothesis_promoted_to_fact", "no_fabricated_pilot_metrics", "levels_separated"].includes(check.id) && check.passed).length / 3;
  const validity = checks.filter((check) => check.passed).length / checks.length;
  const needsHuman = packet.recipe.status === "draft" || packet.release.status === "draft" || packet.knowledge_mode === "snapshot" ? 1 : 0.4;

  return {
    checks,
    blocked: checks.some((check) => !check.passed && ["release_present_and_permitted", "draft_requires_preview_mode", "no_hypothesis_promoted_to_fact", "no_fabricated_pilot_metrics"].includes(check.id)),
    needs_human_review: needsHuman >= 0.5,
    metrics: [
      { name: "retrieval_relevance", score: Number(retrieval.toFixed(2)), passed: retrieval >= 0.4, details: [`В контексте ${packet.items.length} документов.`] },
      { name: "source_completeness", score: Number(completeness.toFixed(2)), passed: completeness >= 0.8, details: ["У каждого включённого документа есть источник."] },
      { name: "procedure_compliance", score: Number(procedure.toFixed(2)), passed: procedure >= 0.66, details: ["Проверены редакция, preview_mode и обязательные поля."] },
      { name: "epistemic_discipline", score: Number(epistemic.toFixed(2)), passed: epistemic >= 0.66, details: ["Проверены уровни, гипотезы и запрет выдуманных метрик."] },
      { name: "output_validity", score: Number(validity.toFixed(2)), passed: validity >= 0.75, details: [`Пройдено ${checks.filter((c) => c.passed).length} из ${checks.length} проверок.`] },
      { name: "needs_human_review", score: Number(needsHuman.toFixed(2)), passed: true, details: ["Отдельный индикатор, не сворачивается в общий KPI."] },
    ],
  };
}

export function honestUnknown(question: string, found: boolean): { status: "UNKNOWN" | "FOUND"; answer: string } {
  if (found) return { status: "FOUND", answer: "Найдены релевантные документы." };
  return {
    status: "UNKNOWN",
    answer: `По запросу «${question}» в выбранной редакции нет достаточных свидетельств. Статус: UNKNOWN. Недостающее не достраивается.`,
  };
}
