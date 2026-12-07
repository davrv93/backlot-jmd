import { artifactLabel, renderArtifactForm } from "/ui/artifact-form.js?v=1";
import { readTheme, saveTheme, studioIcon, revealStudio } from "/ui/studio.js?v=1";
// Backlot project board — renders BoardState and stays live via SSE.

import {
  STAGE_ICONS, el, fmtAgo, fmtClock, fmtDuration, fmtMoney,
  ETAPAS, PREGUNTAS, getJSON, icono, mediaURL, subscribe, thumbURL, waveBars, conVersion, fijarVersion,
} from "/ui/lib.js";
import { cabeceraStoryboard, notasPlano, tiempoPlano, vistaEtapa } from "/ui/vistas-etapa.js";

const rawProjectPath = location.pathname.split("/p/")[1] || "";
const projectId = decodeURIComponent(rawProjectPath);
const encodedProjectId = encodeURIComponent(projectId);
const app = document.getElementById("app");
const modal = document.getElementById("modal");
const player = document.getElementById("player");

let currentTheme = readTheme();
let state = null;
let workspaceView = "stage";
const selectedArtifacts = new Map();
let etapaQuePide;           // undefined until the first paint
let fichaEscenasAbierta = false;
let selectedStage = null;   // stage drawer open for this stage name
let activeRender = 0;
let replay = null;          // {t0, t1, t, playing} — replay mode when non-null
let firstPaint = true;
let selectedShot = null;
let notaAbierta = false;    // the "pedir cambios" field is open
let notaTexto = "";         // kept across live re-renders
let enviando = false;
let tecnicoAbierto = false;
let ultimaFirma = "";
let ultimaPregunta = null;  // the entrance plays once per question, not per refresh
let errorRespuesta = "";

function applyTheme(theme) {
  currentTheme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = currentTheme;
  saveTheme(currentTheme);
}

function renderThemeToggle() {
  const next = currentTheme === "light" ? "dark" : "light";
  return el("button", {
    class: "theme-toggle",
    type: "button",
    title: next === "light" ? "Cambiar a tema claro" : "Cambiar a tema oscuro",
    "aria-label": next === "light" ? "Cambiar a tema claro" : "Cambiar a tema oscuro",
    "aria-pressed": currentTheme === "light" ? "true" : "false",
    onclick: () => {
      applyTheme(next);
      render();
    },
  }, studioIcon(currentTheme === "light" ? "moon" : "sun"));
}

applyTheme(currentTheme);

// ---------------------------------------------------------------------------
// header slate
// ---------------------------------------------------------------------------

function renderSlate(s) {
  const board = s.storyboard;
  const chips = [
    el("span", { class: "chip" }, s.pipeline.pipeline_type),
    board && board.total_duration_seconds
      ? el("span", { class: "chip" }, `${board.scenes.length} escenas · ${fmtDuration(board.total_duration_seconds)}`)
      : null,
    s.style_playbook ? el("span", { class: "chip" }, s.style_playbook) : null,
  ];

  const awaiting = s.stages.find((x) => x.status === "awaiting_human");
  const inProgress = s.stages.find((x) => x.status === "in_progress");
  const stalled = s.stages.find((x) => x.stalled);
  document.documentElement.lang = "es";
  let liveEl;
  if (awaiting) {
    liveEl = el("span", { class: "live" }, el("span", { class: "dot" }), "Espera tu respuesta");
  } else if (stalled) {
    liveEl = el("span", { class: "live", style: "color:var(--red)" },
      el("span", { class: "dot", style: "background:var(--red);animation:none" }), "Sin avance");
  } else if (s.live || inProgress) {
    liveEl = el("span", { class: "live" }, el("span", { class: "dot" }), "Trabajando");
  } else {
    liveEl = el("span", { class: "live idle" }, el("span", { class: "dot" }),
      `En pausa${s.last_activity ? " · " + fmtAgo(s.last_activity) : ""}`);
  }

  const cost = el("div", { class: "cost" });
  if (s.cost) {
    const spent = s.cost.total_spent_usd ?? 0;
    const budget = spent + (s.cost.budget_remaining_usd ?? 0);
    const hasBudget = s.cost.budget_remaining_usd != null;
    const pct = hasBudget && budget > 0 ? Math.min(100, (spent / budget) * 100) : 0;
    cost.append(el("div", { class: "nums" }, el("b", {}, fmtMoney(spent)),
      hasBudget ? el("span", {}, ` / ${fmtMoney(budget)}`) : ""));
    if (hasBudget) {
      cost.append(el("div", { class: "bar" }, el("i", {
        class: pct > 90 ? "crit" : pct > 75 ? "warn" : "", style: `width:${pct}%`,
      })));
    }
    cost.append(el("div", { class: "label" }, "gasto"));
  }

  return el("header", { class: "slate" },
    el("div", { class: "clapper" }),
    el("div", {},
      el("a", { class: "wordmark", href: "/", style: "text-decoration:none" }, "Biblioteca"),
      el("h1", {}, s.title),
    ),
    ...chips,
    el("div", { class: "spacer" }),
    renderThemeToggle(),
    liveEl,
    cost,
  );
}

// ---------------------------------------------------------------------------
// stage rail
// ---------------------------------------------------------------------------

const etapa = (name) => ETAPAS[name] || humanize(name);

function stageSub(st) {
  if (st.status === "awaiting_human") return "espera tu respuesta";
  if (st.status === "in_progress" && st.stalled) {
    return `sin avance hace ${st.stalled_minutes} min\npregunta al agente`;
  }
  if (st.status === "in_progress" && st.partial_progress) {
    const done = st.partial_progress.completed_scene_ids;
    if (Array.isArray(done)) return `${done.length} escena${done.length === 1 ? "" : "s"} lista${done.length === 1 ? "" : "s"}`;
    return "en curso";
  }
  if (st.status === "in_progress") return "en curso";
  if (st.status === "failed") return st.error ? String(st.error).slice(0, 60) : "falló";
  if (st.timestamp) {
    const approved = st.gated && st.human_approved ? " · aprobado" : "";
    return fmtClock(st.timestamp) + approved;
  }
  return "";
}

function renderRail(s) {
  const rail = el("nav", { class: "rail" });
  let pendingIndex = 1;
  for (const st of s.stages) {
    const cls = st.status === "completed" ? "done"
      : st.status === "in_progress" ? (st.stalled ? "active stalled" : "active")
      : st.status === "awaiting_human" ? "await"
      : st.status === "failed" ? "failed" : "";
    const icon = STAGE_ICONS[st.status] || String(pendingIndex);
    if (!STAGE_ICONS[st.status]) pendingIndex += 1;
    const node = el("div", {
      class: `stage ${cls}${selectedStage === st.name ? " selected" : ""}${st.undeclared ? " undeclared" : ""}`,
      title: st.undeclared ? `"${st.name}" ran but isn't declared by this pipeline's manifest` : null,
      onclick: () => toggleDrawer(st.name),
    },
      el("span", { class: "line" }),
      el("span", { class: "node" }, icon),
      el("span", { class: "name" }, etapa(st.name)),
      el("span", { class: "sub", style: "white-space:pre-line" },
        st.undeclared ? `${stageSub(st)}\nunlisted`.trim() : stageSub(st)),
    );
    rail.append(node);
  }
  return rail;
}

function toggleDrawer(stageName) {
  selectedStage = selectedStage === stageName ? null : stageName;
  render();
}

const STAGE_ARTIFACTS = {
  research: ["research_brief"],
  proposal: ["proposal_packet"],
  idea: ["brief"],
  script: ["script"],
  scene_plan: ["scene_plan"],
  assets: ["asset_manifest"],
  edit: ["edit_decisions"],
  compose: ["render_report", "final_review"],
  publish: ["publish_log"],
};

function artifactNamesForStage(st) {
  const declared = Array.isArray(st.produces) ? st.produces : [];
  const fallback = STAGE_ARTIFACTS[st.name] || [];
  return [...new Set([...declared, ...fallback].filter(Boolean))];
}

function reviewMetrics(review) {
  const nested = review && review.summary && typeof review.summary === "object"
    ? review.summary : {};
  return {
    critical: Number((review && review.critical) ?? nested.critical ?? 0),
    suggestions: Number((review && review.suggestions) ?? nested.suggestions ?? 0),
    nitpicks: Number((review && review.nitpicks) ?? nested.nitpicks ?? 0),
  };
}

function reviewSummaryText(review) {
  if (!review) return "";
  if (typeof review.summary === "string") return review.summary;
  const nested = review.summary && typeof review.summary === "object" ? review.summary : {};
  const counts = reviewMetrics(review);
  return [
    review.decision,
    `${counts.critical} critical`,
    `${counts.suggestions} suggestion${counts.suggestions === 1 ? "" : "s"}`,
    nested.review_focus_met ? `review focus ${nested.review_focus_met}` : null,
    nested.schema_validation,
  ].filter(Boolean).join(" · ");
}

function renderDrawer(s) {
  if (!selectedStage) return null;
  const st = s.stages.find((x) => x.name === selectedStage);
  if (!st) return null;

  const body = el("div", { class: "drawer-body" });

  if (st.review) {
    const metrics = reviewMetrics(st.review);
    const summary = reviewSummaryText(st.review);
    body.append(el("div", { class: "findings", style: "margin-bottom:12px" },
      el("span", { class: `f ${metrics.critical ? "crit" : ""}` }, `${metrics.critical} critical`),
      el("span", { class: `f ${metrics.suggestions ? "sugg" : ""}` }, `${metrics.suggestions} suggestions`),
      el("span", { class: "f" }, `${metrics.nitpicks} nitpicks`),
      summary ? el("span", { style: "font-size:calc(11.5px * var(--fs-scale));color:var(--text-2);margin-left:8px" }, summary) : null,
    ));
  }

  const names = artifactNamesForStage(st);
  let shown = false;
  for (const name of names) {
    const artifact = s.artifacts[name];
    if (!artifact) continue;
    shown = true;
    body.append(
      el("div", { class: "d-cat", style: "font-family:var(--mono);font-size:calc(9.5px * var(--fs-scale));color:var(--text-3);letter-spacing:.1em;text-transform:uppercase;margin:6px 0 4px" }, name),
      el("pre", {}, JSON.stringify(artifact, null, 2)),
    );
  }
  if (!shown) {
    body.append(el("div", { class: "hint" },
      st.status === "pending" ? "This stage hasn't run yet." : "No canonical artifact found on disk for this stage."));
  }

  return el("div", { class: "drawer" },
    el("div", { class: "drawer-head" },
      el("h3", {}, `${st.name} — ${st.status}`),
      st.gate_skipped ? el("span", { class: "gate-chip" }, "⚑ GATE SKIPPED") : null,
      st.versions > 1 ? el("span", { class: "ver-chip" }, `v${st.versions}`) : null,
      st.timestamp ? el("span", { class: "meta", style: "font-family:var(--mono);font-size:calc(10.5px * var(--fs-scale));color:var(--text-3)" }, st.timestamp) : null,
      el("span", { class: "close", onclick: () => toggleDrawer(st.name) }, "CLOSE ✕"),
    ),
    body,
  );
}

// ---------------------------------------------------------------------------
// script card
// ---------------------------------------------------------------------------

function scriptSections(script, limit) {
  const sections = script.sections || [];
  const shown = limit ? sections.slice(0, limit) : sections;
  const nodes = [];
  for (const sec of shown) {
    nodes.push(el("div", { class: "sp-slug" },
      `${(sec.id || "").toUpperCase()} — ${sec.label || "Section"} `,
      el("span", { class: "tc" }, `${fmtDuration(sec.start_seconds)} – ${fmtDuration(sec.end_seconds)}`)));
    if (sec.text) nodes.push(el("div", { class: "sp-action" }, sec.text));
    if (sec.speaker_directions) nodes.push(el("div", { class: "sp-paren" }, `(${sec.speaker_directions})`));
    const cues = sec.enhancement_cues || [];
    if (cues.length) {
      nodes.push(el("div", { style: "margin-left:42px" },
        cues.map((c) => el("span", { class: "sp-cue" }, `▸ ${c.type} · ${String(c.description || "").slice(0, 60)}`))));
    }
  }
  if (limit && sections.length > limit) {
    nodes.push(el("div", { class: "sp-fade" }, `… ${sections.length - limit} more sections`));
  }
  return nodes;
}

function renderScriptCard(s) {
  const script = s.artifacts.script;
  if (!script) return null;
  const scriptStage = s.stages.find((x) => x.name === "script");
  const status = scriptStage ? scriptStage.status : "unknown";
  const stamp = status === "completed"
    ? el("span", { class: "script-status script-approved" }, "APROBADO")
    : status === "awaiting_human"
      ? el("span", { class: "script-status script-pending" }, "PENDING APPROVAL")
      : status === "in_progress"
        ? el("span", { class: "script-status script-draft" }, "DRAFTING")
        : null;

  const card = el("div", { class: "script-card script-preview", title: "Click to expand full script", onclick: openScriptModal },
    stamp,
    el("div", { class: "sp-title" }, script.title || s.title),
    el("div", { class: "sp-meta" },
      `script · ${fmtDuration(script.total_duration_seconds)} · ${(script.sections || []).length} sections`),
    ...scriptSections(script, 4),
    el("span", { class: "sp-expand" }, "⤢ EXPAND SCRIPT"),
  );
  return card;
}

function humanize(value) {
  return String(value || "artifact").replaceAll("_", " ");
}

function shortText(value, limit = 180) {
  const text = String(value || "").trim();
  return text.length > limit ? `${text.slice(0, limit - 1)}…` : text;
}

function reviewFact(label, value) {
  if (value == null || value === "") return null;
  return el("div", { class: "approval-fact" },
    el("span", {}, label),
    el("b", {}, value),
  );
}

function reviewFacts(items) {
  const facts = items.filter(Boolean);
  return facts.length ? el("div", { class: "approval-facts" }, facts) : null;
}

function titledItems(items, selectedId = null) {
  const rows = (items || []).slice(0, 4).map((item, index) => {
    if (item == null) return null;
    if (typeof item !== "object") {
      return el("li", {}, shortText(item));
    }
    const id = item.id || item.concept_id || item.option_id;
    const title = item.title || item.name || item.display_name || item.label || id || item.path || item.platform || item.description || `Item ${index + 1}`;
    const detail = item.hook || item.why_this_works || item.summary || item.description || item.silhouette_notes;
    return el("li", { class: id && id === selectedId ? "selected" : "" },
      el("div", { class: "approval-item-title" }, shortText(title, 100),
        id && id === selectedId ? el("span", { class: "approval-selected" }, "SELECTED") : null),
      detail && detail !== title ? el("p", {}, shortText(detail)) : null,
    );
  }).filter(Boolean);
  return rows.length ? el("ul", { class: "approval-items" }, rows) : null;
}

function genericArtifactSummary(artifact) {
  const facts = [];
  const items = [];
  for (const [key, value] of Object.entries(artifact || {})) {
    if (["version", "decision_log_ref"].includes(key)) continue;
    if (["string", "number", "boolean"].includes(typeof value)) {
      facts.push(reviewFact(humanize(key), shortText(value, 90)));
    } else if (Array.isArray(value)) {
      facts.push(reviewFact(humanize(key), `${value.length} item${value.length === 1 ? "" : "s"}`));
      if (!items.length && value.length) items.push(titledItems(value));
    }
    if (facts.length >= 6) break;
  }
  return [reviewFacts(facts), ...items].filter(Boolean);
}

function artifactReviewContent(name, artifact) {
  if (name === "brief") {
    return [
      artifact.hook ? el("p", { class: "approval-lead" }, artifact.hook) : null,
      reviewFacts([
        reviewFact("platform", artifact.target_platform),
        reviewFact("duration", artifact.target_duration_seconds != null ? fmtDuration(artifact.target_duration_seconds) : null),
        reviewFact("tone", artifact.tone),
        reviewFact("style", artifact.style),
      ]),
      titledItems(artifact.key_points),
    ].filter(Boolean);
  }
  if (name === "proposal_packet") {
    const selected = (artifact.selected_concept || {}).concept_id;
    const plan = artifact.production_plan || {};
    const cost = artifact.cost_estimate || {};
    return [
      reviewFacts([
        reviewFact("runtime", plan.render_runtime),
        reviewFact("pipeline", plan.pipeline),
        reviewFact("estimated cost", cost.total_estimated_usd != null ? fmtMoney(cost.total_estimated_usd) : null),
        reviewFact("concepts", Array.isArray(artifact.concept_options) ? artifact.concept_options.length : null),
      ]),
      titledItems(artifact.concept_options, selected),
      (artifact.selected_concept || {}).rationale
        ? el("p", { class: "approval-rationale" },
          el("b", {}, "WHY THIS CONCEPT  "), shortText(artifact.selected_concept.rationale))
        : null,
    ].filter(Boolean);
  }
  if (name === "research_brief") {
    return [
      artifact.topic ? el("p", { class: "approval-lead" }, artifact.topic) : null,
      reviewFacts([
        reviewFact("sources", Array.isArray(artifact.sources) ? artifact.sources.length : null),
        reviewFact("data points", Array.isArray(artifact.data_points) ? artifact.data_points.length : null),
        reviewFact("angles", Array.isArray(artifact.angles_discovered) ? artifact.angles_discovered.length : null),
      ]),
      titledItems(artifact.angles_discovered),
    ].filter(Boolean);
  }
  if (name === "script") {
    const first = (artifact.sections || [])[0];
    return [
      reviewFacts([
        reviewFact("duration", fmtDuration(artifact.total_duration_seconds)),
        reviewFact("sections", (artifact.sections || []).length),
      ]),
      first && first.text ? el("p", { class: "approval-lead" }, shortText(first.text, 220)) : null,
      el("p", { class: "approval-guidance" }, "The complete script preview is shown directly below."),
    ].filter(Boolean);
  }
  if (name === "scene_plan") {
    const scenes = artifact.scenes || [];
    const end = scenes.reduce((max, scene) => Math.max(max, Number(scene.end_seconds) || 0), 0);
    return [
      reviewFacts([
        reviewFact("scenes", scenes.length),
        reviewFact("duration", end ? fmtDuration(end) : null),
      ]),
      titledItems(scenes),
      el("p", { class: "approval-guidance" }, "Review timing and shot coverage in the storyboard below."),
    ].filter(Boolean);
  }
  if (name === "asset_manifest") {
    const assets = artifact.assets || [];
    const types = [...new Set(assets.map((asset) => asset.type).filter(Boolean))];
    return [
      reviewFacts([
        reviewFact("assets", assets.length),
        reviewFact("types", types.join(", ")),
        reviewFact("generation cost", artifact.total_cost_usd != null ? fmtMoney(artifact.total_cost_usd) : null),
      ]),
      titledItems(assets),
      el("p", { class: "approval-guidance" }, "Inspect every generated take in the filmstrip below before approving compose."),
    ].filter(Boolean);
  }
  if (name === "edit_decisions") {
    return [
      reviewFacts([
        reviewFact("cuts", Array.isArray(artifact.cuts) ? artifact.cuts.length : null),
        reviewFact("runtime", artifact.render_runtime || (artifact.metadata || {}).render_runtime),
      ]),
      titledItems(artifact.cuts),
    ].filter(Boolean);
  }
  if (name === "render_report") {
    return [
      reviewFacts([
        reviewFact("outputs", Array.isArray(artifact.outputs) ? artifact.outputs.length : null),
        reviewFact("duration", artifact.duration_seconds != null ? fmtDuration(artifact.duration_seconds) : null),
      ]),
      titledItems(artifact.outputs),
    ].filter(Boolean);
  }
  if (name === "publish_log") {
    return [
      reviewFacts([reviewFact("destinations", Array.isArray(artifact.entries) ? artifact.entries.length : null)]),
      titledItems((artifact.entries || []).map((entry) => ({
        title: entry.platform || entry.destination || "Publish destination",
        description: [entry.status, entry.url].filter(Boolean).join(" · "),
      }))),
    ].filter(Boolean);
  }
  return genericArtifactSummary(artifact);
}

function artifactReviewTitle(name, artifact, s) {
  if (name === "proposal_packet") {
    const selected = (artifact.selected_concept || {}).concept_id;
    const concept = (artifact.concept_options || []).find((item) => item.id === selected);
    return (concept && concept.title) || "Production proposal";
  }
  if (name === "research_brief") return artifact.topic || "Research brief";
  if (name === "scene_plan") return "Scene plan";
  if (name === "asset_manifest") return "Generated assets";
  if (name === "edit_decisions") return "Edit decisions";
  if (name === "render_report") return "Render report";
  if (name === "publish_log") return "Publish plan";
  return artifact.title || artifact.name || s.title;
}

function renderApprovalReview(s) {
  const awaiting = s.stages.find((item) => item.status === "awaiting_human");
  if (!awaiting || awaiting.name === "publish") return null;

  const names = artifactNamesForStage(awaiting);
  const entries = names
    .filter((name) => name !== "decision_log")
    .map((name) => [name, s.artifacts[name]])
    .filter(([, artifact]) => artifact && typeof artifact === "object");
  const review = awaiting.review || {};
  const reviewSummary = reviewSummaryText(review);

  const artifacts = entries.map(([name, artifact]) => el("article", {
    class: "approval-artifact",
    "data-artifact": name,
  },
    el("div", { class: "approval-artifact-kicker" }, humanize(name)),
    el("h2", {}, artifactReviewTitle(name, artifact, s)),
    ...artifactReviewContent(name, artifact),
  ));

  if (!artifacts.length) return null;

  return el("section", { class: "approval-review", "data-stage": awaiting.name },
    reviewSummary ? el("div", { class: "approval-review-note" }, shortText(reviewSummary, 260)) : null,
    el("div", { class: "approval-artifacts" }, artifacts),
    el("div", { class: "approval-review-foot" },
      el("button", { type: "button", onclick: () => toggleDrawer(awaiting.name) }, "Ver todo el detalle"),
    ),
  );
}

function openScriptModal() {
  const script = state && state.artifacts.script;
  if (!script) return;
  modal.innerHTML = "";
  modal.append(
    el("span", { class: "modal-close", onclick: closeModal }, "ESC · CLOSE"),
    el("div", { class: "modal-page" },
      el("div", { class: "script-card", style: "cursor:default" },
        el("div", { class: "sp-title" }, script.title || state.title),
        el("div", { class: "sp-meta" },
          `script · ${fmtDuration(script.total_duration_seconds)} · ${(script.sections || []).length} sections`),
        ...scriptSections(script, 0),
        el("div", { class: "sp-fade" }, "END"),
      )),
  );
  modal.classList.add("open");
}

function openNarrModal(card) {
  modal.innerHTML = "";
  const meta = [sceneLabel(card.id), card.section_label, fmtDuration(card.duration_seconds)]
    .filter(Boolean).join(" · ");
  modal.append(
    el("span", { class: "modal-close", onclick: closeModal }, "ESC · CLOSE"),
    el("div", { class: "modal-page" },
      el("div", { class: "script-card", style: "cursor:default" },
        el("div", { class: "sp-meta" }, meta),
        card.narration ? el("div", { class: "sp-action", style: "margin-left:0" }, card.narration) : null,
        card.shot_intent ? el("div", { class: "sp-paren", style: "margin-left:0" }, `Intent — ${card.shot_intent}`) : null,
        card.description ? el("div", { class: "sp-paren", style: "margin-left:0" }, card.description) : null,
      )),
  );
  modal.classList.add("open");
}

function closeModal() { modal.classList.remove("open"); }
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

// ---------------------------------------------------------------------------
// right rail: decisions, activity
// ---------------------------------------------------------------------------

function renderDecisions(s) {
  const log = s.artifacts.decision_log;
  const decisions = (log && log.decisions) || [];
  if (!decisions.length) return null;
  const body = el("div", { class: "panel-body" });
  // Collapse by category+subject: a decision that changed mid-run (e.g. voice
  // openai_onyx → chirp3) is superseded by the later entry — show the CURRENT
  // choice, not the first one recorded, and mark that it was revised.
  const current = new Map();
  decisions.forEach((d, i) => {
    const key = `${d.category || "decision"}::${d.subject || ""}`;
    const prev = current.get(key);
    current.set(key, { d, order: i, revised: prev ? prev.revised + 1 : 0 });
  });
  const shown = [...current.values()].sort((a, b) => b.order - a.order).slice(0, 8);
  for (const { d, revised } of shown) {
    const selLabel = (() => {
      // Prefer the human label of the selected option over its bare id.
      const opt = (d.options_considered || []).find((o) => (o.option_id ?? o.label) === d.selected);
      return (opt && opt.label) || d.selected || "";
    })();
    const alts = (d.options_considered || [])
      .filter((o) => (o.option_id ?? o.label) !== d.selected && (o.option_id || o.label));
    body.append(el("div", { class: "decision" },
      el("div", { class: "d-cat" }, `${d.category || "decision"}${d.confidence ? ` · ${d.confidence}` : ""}`,
        revised ? el("span", { class: "d-revised" }, " · actualizada") : null),
      el("div", { class: "d-pick" }, `${d.subject || ""} `, el("span", { class: "arrow" }, "→"), ` ${selLabel}`),
      d.reason ? el("div", { class: "d-why" }, d.reason) : null,
      alts.length ? el("div", { class: "d-alt" }, "También se evaluó: ",
        alts.slice(0, 3).map((o, i) => [i ? " · " : "", el("s", {}, o.label || o.option_id)]).flat()) : null,
    ));
  }
  return el("div", { class: "panel" },
    el("div", { class: "panel-head" }, el("h2", {}, "Decisiones"), el("span", { class: "meta" }, "decision_log.json")),
    body);
}

function renderActivity(s) {
  const events = s.events || [];
  if (!events.length) return null;
  const body = el("div", { class: "panel-body" });
  // A start is "running" only until a later finish/error for the same
  // tool+scene closes it — closed starts are dropped (the finish row tells
  // the story), unmatched starts render as live. Counted (not keyed-single)
  // so parallel runs of the same tool on the same scene stay visible.
  const open = new Map(); // key -> {count, ev}
  const rows = [];
  for (const ev of events) {
    const key = `${ev.tool}:${ev.scene_id || ""}`;
    if (ev.event === "start") {
      const slot = open.get(key) || { count: 0, ev };
      slot.count += 1;
      slot.ev = ev;
      open.set(key, slot);
    } else {
      const slot = open.get(key);
      if (slot) {
        slot.count -= 1;
        if (slot.count <= 0) open.delete(key);
      }
      rows.push(ev);
    }
  }
  for (const slot of open.values()) rows.push(slot.ev);
  rows.sort((a, b) => String(a.ts).localeCompare(String(b.ts)));
  for (const ev of rows.slice(-10).reverse()) {
    let statusEl;
    if (ev.event === "finish") {
      statusEl = el("span", { class: `status ${ev.success === false ? "err" : "ok"}` },
        `${ev.success === false ? "✕" : "✓"}${ev.duration_s != null ? ` ${ev.duration_s.toFixed ? ev.duration_s.toFixed(1) : ev.duration_s}s` : ""}${ev.cost_usd ? ` ${fmtMoney(ev.cost_usd)}` : ""}`);
    } else if (ev.event === "error") {
      statusEl = el("span", { class: "status err" }, "✕");
    } else {
      statusEl = el("span", { class: "status run" }, "● en curso");
    }
    body.append(el("div", { class: "act-row" },
      el("span", { class: "t" }, fmtClock(ev.ts)),
      el("span", { class: "tool" }, ev.tool || ""),
      el("span", { class: "target" }, ev.scene_id || ""),
      statusEl,
    ));
  }
  return el("div", { class: "panel" },
    el("div", { class: "panel-head" }, el("h2", {}, "Actividad"), el("span", { class: "meta" }, "events.jsonl")),
    body);
}

// ---------------------------------------------------------------------------
// storyboard filmstrip
// ---------------------------------------------------------------------------

function sceneLabel(id) {
  // "sc4" → "SC 04", "scene-11" → "SC 11", anything else → uppercased id
  const m = String(id).match(/(\d+)\s*$/);
  if (m) return `SC ${m[1].padStart(2, "0")}`;
  return String(id).toUpperCase().slice(0, 10);
}

function sceneCard(s, card) {
  const dur = card.duration_seconds;
  const width = Math.max(132, Math.min(300, 70 + (dur || 3) * 26));
  const wrap = el("div", { class: "scene-card", style: `width:${width}px` });

  const slate = el("div", { class: "sc-slate" },
    el("span", { class: "num" }, sceneLabel(card.id)),
    card.takes.length > 1 ? el("span", { class: "take" }, `T${card.takes.length}`) : null,
    card.hero_moment ? el("span", { class: "hero" }, "★ HERO") : null,
    el("span", { class: "dur" }, fmtDuration(dur)),
  );
  wrap.append(slate);

  // visual slot
  let thumb;
  if (card.generating) {
    thumb = el("div", { class: "thumb generating" },
      el("div", { class: "shimmer" }),
      el("div", { class: "gen-label" },
        el("span", {}, "◉ GENERATING"),
        el("span", { class: "sub" }, card.generating_tool || "")));
  } else if (card.visual && card.visual.exists) {
    const v = card.visual;
    const badge = [v.model || v.source_tool, v.cost_usd != null ? fmtMoney(v.cost_usd) : null,
      v.quality_score != null ? `q ${v.quality_score}` : null].filter(Boolean).join(" · ");
    if (v.type === "video") {
      thumb = el("div", { class: "thumb approved" },
        el("video", { src: mediaURL(s.project_id, v.path), muted: "", preload: "metadata", playsinline: "" }),
        el("span", { class: "play" }, "▶"),
        badge ? el("span", { class: "badge" }, badge) : null);
      thumb.onclick = () => {
        const vid = thumb.querySelector("video");
        if (vid.paused) vid.play(); else vid.pause();
      };
    } else {
      const img = el("img", { src: thumbURL(s.project_id, v.path, 640), loading: "lazy", alt: "" });
      // A thumbnail that fails to load must never show a broken-image icon —
      // fall back to the shot spec in place (F: broken links).
      img.onerror = () => {
        const t = img.closest(".thumb");
        if (!t) return;
        t.className = "thumb spec";
        t.innerHTML = "";
        t.append(el("div", { class: "spec-in" },
          el("div", { class: "spec-desc" }, card.description || "asset unavailable"),
          el("div", { class: "spec-shot" }, [card.framing, card.movement].filter(Boolean).join(" · ").slice(0, 70))));
      };
      thumb = el("div", { class: "thumb approved" }, img,
        v.snapshot ? el("span", { class: "badge" }, "snapshot") : (badge ? el("span", { class: "badge" }, badge) : null));
    }
  } else if (card.type === "animation") {
    // Bespoke/atelier scene with no snapshot yet — name it as such rather
    // than "no asset yet" (the composition IS the asset).
    thumb = el("div", { class: "thumb spec bespoke" },
      el("div", { class: "spec-in" },
        el("span", { class: "bespoke-tag" }, "◆ BESPOKE"),
        el("div", { class: "spec-desc" }, card.description || ""),
        el("div", { class: "spec-shot" }, "hand-authored composition")));
  } else if (card.visual && !card.visual.exists) {
    thumb = el("div", { class: "thumb missing" },
      el("div", { class: "spec-in" },
        el("span", { class: "warn-ic" }, "⚑"),
        el("div", { class: "spec-desc" }, "asset in manifest, file missing"),
        el("div", { class: "spec-shot" }, card.visual.path || "")));
  } else if (card.type === "text_card") {
    thumb = el("div", { class: "thumb textcard" },
      el("div", { class: "tc-copy" }, (card.narration || card.description || "").slice(0, 48)));
  } else if (card.required_assets.length) {
    thumb = el("div", { class: "thumb missing" },
      el("div", { class: "spec-in" },
        el("span", { class: "warn-ic" }, "⚑"),
        el("div", { class: "spec-desc" }, "no asset yet"),
        el("div", { class: "spec-shot" }, (card.required_assets[0].description || "").slice(0, 60))));
  } else {
    thumb = el("div", { class: "thumb spec" },
      el("div", { class: "spec-in" },
        el("div", { class: "spec-desc" }, card.description || ""),
        el("div", { class: "spec-shot" }, [card.framing, card.movement].filter(Boolean).join(" · ").slice(0, 70))));
  }
  wrap.append(thumb);

  // shot language chips
  const sl = card.shot_language;
  if (sl) {
    wrap.append(el("div", { class: "shotchips", style: "display:flex;flex-wrap:wrap;gap:4px;padding:7px 2px 0" },
      [sl.shot_size, sl.camera_movement, sl.lens_mm ? `${sl.lens_mm}mm` : null, sl.lighting_key]
        .filter(Boolean)
        .map((t) => el("span", { style: "font-family:var(--mono);font-size:calc(8.5px * var(--fs-scale));letter-spacing:.04em;color:#62626c;border:1px solid #212129;border-radius:3px;padding:1px 5px" }, String(t).replaceAll("_", " ")))));
  }

  // takes drawer
  if (card.takes.length > 1) {
    const takes = el("div", { class: "takes" });
    card.takes.forEach((t, i) => {
      const isActive = card.visual && (
        t === card.visual
        || (t.path && t.path === card.visual.path)
        || (t.id && t.id === card.visual.id)
      );
      const tk = el("span", { class: `tk${isActive ? " active" : ""}`, title: `take ${i + 1}` });
      if (t.exists && t.type === "image") tk.append(el("img", { src: thumbURL(s.project_id, t.path, 320), loading: "lazy", alt: "" }));
      takes.append(tk);
    });
    takes.append(el("span", { class: "tk-label" }, `${card.takes.length} TAKES`));
    wrap.append(takes);
  }

  // narration + audio — clickable to read in full (F: narration text cut off)
  if (card.narration) {
    const long = card.narration.length > 90;
    wrap.append(el("div", {
      class: `narr${long ? " clip" : ""}`,
      title: "Click to read the full narration",
      onclick: () => openNarrModal(card),
    }, card.narration, long ? el("span", { class: "narr-more" }, "⤢") : null));
  } else if (card.shot_intent || card.description) {
    wrap.append(el("div", { class: "narr tc-note" }, (card.shot_intent || card.description || "").slice(0, 110)));
  }
  const narrAudio = card.audio.find((a) => a.exists && (a.type === "narration" || a.type === "audio"));
  if (narrAudio) {
    const wave = el("div", { class: "wave", style: "cursor:pointer", title: "Play narration" });
    waveBars(wave, card.id + narrAudio.path);
    wave.append(el("span", { class: "wv-time" }, narrAudio.duration_seconds ? fmtDuration(narrAudio.duration_seconds) : "♪"));
    wave.onclick = () => {
      player.src = mediaURL(s.project_id, narrAudio.path);
      player.play();
    };
    wrap.append(wave);
  }
  return wrap;
}

function renderStoryboard(s) {
  const board = s.storyboard;
  if (!board) return null;
  const strip = el("div", { class: "filmstrip" });
  for (const card of board.scenes) strip.append(sceneCard(s, card));
  return el("div", {},
    el("div", { class: "section-title" }, "Escenas",
      el("span", { class: "meta" },
        `${board.scenes.length} escenas${board.total_duration_seconds ? ` · ${fmtDuration(board.total_duration_seconds)}` : ""} · card width ∝ duration`)),
    el("div", { class: "strip-outer" }, strip));
}

// ---------------------------------------------------------------------------
// renders + degraded media
// ---------------------------------------------------------------------------

function renderRenders(s) {
  const renders = s.media.renders;
  if (!renders.length) return null;
  if (activeRender >= renders.length) activeRender = 0;
  const current = renders[activeRender];
  // Full re-renders (every SSE refresh) must not reset an in-progress
  // watch: carry playback position/state over to the recreated element.
  const prev = document.querySelector(".render-hero video");
  const src = mediaURL(s.project_id, current.path);
  // preload="metadata" gives the element its intrinsic aspect ratio (and a
  // poster frame) before playback — without it a portrait 9:16 render sits
  // in a letterboxed 100%-wide black box that reads as landscape.
  const video = el("video", { src, controls: "", preload: "metadata" });
  // Click the frame to start playback (controls handle pause/scrub) — the
  // big player was inert to a click on the picture itself.
  video.addEventListener("click", () => { if (video.paused) video.play().catch(() => {}); });
  if (prev && prev.getAttribute("src") === src && (prev.currentTime > 0 || !prev.paused)) {
    const t = prev.currentTime;
    const wasPlaying = !prev.paused && !prev.ended;
    video.addEventListener("loadedmetadata", () => { video.currentTime = t; }, { once: true });
    video.setAttribute("preload", "metadata");
    if (wasPlaying) video.autoplay = true;
  }
  const versions = el("div", { class: "render-meta" },
    renders.map((r, i) => el("span", {
      class: `v${i === activeRender ? " active" : ""}`,
      onclick: () => { activeRender = i; render(); },
    }, `${r.path.split("/").pop()}${r.at_root ? " · root" : ""}`)),
    el("span", { style: "margin-left:auto" }, `${(current.size / 1048576).toFixed(1)} MB`),
  );
  return el("div", {},
    el("div", { class: "section-title" }, "Video",
      el("span", { class: "meta" }, `${renders.length} versión${renders.length === 1 ? "" : "es"}`)),
    el("div", { class: "render-hero" }, video),
    versions);
}

function renderFoundMedia(s) {
  // Degraded view: show discovered snapshots when there's no storyboard.
  if (s.storyboard || !s.media.snapshots.length) return null;
  const grid = el("div", { class: "found-grid" });
  for (const snap of s.media.snapshots.slice(0, 12)) {
    grid.append(el("div", { class: "thumb" },
      el("img", { src: thumbURL(s.project_id, snap.path, 640), loading: "lazy", alt: "" })));
  }
  return el("div", {},
    el("div", { class: "section-title" }, "Lo encontrado en la carpeta",
      el("span", { class: "meta" }, "snapshots / verification frames")),
    grid);
}

function renderNoState(s) {
  if (s.has_pipeline_state) return null;
  return el("div", { class: "notice", style: "border-color:#2b2b33;background:var(--surface-2);color:var(--text-3)" },
    el("span", { style: "font-size:calc(15px * var(--fs-scale))" }, "◌"),
    el("span", {},
      el("b", { style: "color:var(--text-2)" }, "No pipeline state. "),
      "This project has no checkpoints — Backlot is showing what it found on disk. ",
      "Runs that follow the checkpoint protocol get the full board."));
}

const RESPUESTAS = {
  aprobar: "Aprobado",
  cambios: "Cambios pedidos",
  detener: "Producción detenida",
};

async function responder(stage, decision, nota = "") {
  enviando = true;
  errorRespuesta = "";
  render();
  try {
    const res = await fetch(`/api/project/${encodedProjectId}/respuesta/${encodeURIComponent(stage)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, nota }),
    });
    if (!res.ok) throw new Error((await res.json()).detail || "No se pudo guardar");
    notaAbierta = false;
    notaTexto = "";
    await refresh();
  } catch (err) {
    errorRespuesta = `${err.message}. Tu respuesta no se guardó; inténtalo otra vez.`;
  }
  enviando = false;
  render();
}

// Players survive re-renders: rebuilding one would cut the sound mid-listen.
const reproductores = new Map();

function renderEscuchas(s) {
  const lista = s.escuchas || [];
  if (!lista.length) return el("p", { class: "gate-sin-audio" }, "Todavía no hay audio para escuchar.");
  let voz = 0;
  let musica = 0;
  return el("div", { class: "gate-escuchas" }, lista.map((a) => {
    const src = mediaURL(s.project_id, a.path);
    if (!reproductores.has(src)) reproductores.set(src, el("audio", { src, controls: "", preload: "metadata" }));
    const nombre = a.tipo === "voz" ? (a.plano ? `Voz · plano ${a.plano}` : `Voz ${(voz += 1)}`)
      : a.mezcla ? "Música ajustada al video" : `Música${(musica += 1) > 1 ? ` ${musica}` : ""}`;
    const audio = reproductores.get(src);
    audio.setAttribute("aria-label", nombre);
    return el("div", { class: "gate-escucha" }, el("b", {}, nombre), a.texto ? el("p", {}, a.texto) : null, audio);
  }));
}

function renderPregunta(s) {
  const gate = s.stages.find((x) => x.status === "awaiting_human");
  if (!gate || replay) return null;
  let [pregunta, ayuda] = PREGUNTAS[gate.name] || [`¿Apruebas ${etapa(gate.name).toLowerCase()}?`, "Revísalo antes de continuar."];
  if (gate.name === "assets" && !(s.escuchas || []).some((a) => a.tipo === "voz")) {
    [pregunta, ayuda] = ["¿Suena bien la música?", "Este video no lleva voz. Escucha la música antes de armar el video."];
  }
  const i = s.stages.indexOf(gate);
  const siguiente = s.stages[i + 1];
  const costo = s.artifacts.proposal_packet?.cost_estimate?.total_estimated_usd;
  const dato = gate.name === "proposal" && costo != null ? `Costo estimado del video: ${fmtMoney(costo)}` : null;
  const hecho = (s.respuestas || {})[gate.name];

  if (hecho) {
    return el("section", { class: "gate gate-hecho", "aria-live": "polite" },
      el("div", { class: "gate-sello" }, icono("check")),
      el("div", { class: "gate-texto" },
        el("h2", {}, RESPUESTAS[hecho.decision]),
        hecho.nota ? el("p", { class: "gate-nota-dada" }, hecho.nota) : null,
        el("p", {}, hecho.decision === "detener"
          ? "El agente no seguirá con esta producción."
          : s.agente_conectado ? "Enviada a tu agente: ya sigue con la producción."
            : "Respuesta guardada. Tu agente la leerá y seguirá. Si no avanza, escríbele «continúa» en el chat."),
      ),
      el("button", { type: "button", class: "gate-link", disabled: enviando ? "" : null, onclick: () => {
        s.respuestas[gate.name] = null;
        delete state.respuestas[gate.name];
        render();
      } }, "Cambiar respuesta"),
    );
  }

  const nota = el("textarea", {
    class: "gate-nota", rows: "3", maxlength: "2000", id: "gate-nota",
    placeholder: "Ejemplo: cambia la primera frase y usa un tono más cercano",
    oninput: (e) => { notaTexto = e.target.value; },
  });
  nota.value = notaTexto;

  const nueva = gate.name !== ultimaPregunta;
  ultimaPregunta = gate.name;
  return el("section", { class: `gate${nueva ? " gate-nueva" : ""}`, "data-stage": gate.name },
    el("div", { class: "gate-texto" },
      el("h2", {}, pregunta),
      el("p", {}, ayuda),
      dato ? el("p", { class: "gate-dato" }, dato) : null,
    ),
    gate.name === "assets" ? renderEscuchas(s) : null,
    notaAbierta
      ? el("div", { class: "gate-cambios" },
        el("label", { for: "gate-nota" }, "¿Qué quieres cambiar?"),
        nota,
        el("div", { class: "gate-acciones" },
          el("button", { type: "button", class: "gate-btn primario", disabled: enviando ? "" : null,
            onclick: () => {
              if (!notaTexto.trim()) { errorRespuesta = "Escribe qué quieres cambiar."; render(); return; }
              responder(gate.name, "cambios", notaTexto);
            } }, "Enviar cambios"),
          el("button", { type: "button", class: "gate-btn", onclick: () => { notaAbierta = false; errorRespuesta = ""; render(); } }, "Volver"),
        ))
      : el("div", { class: "gate-acciones" },
        el("button", { type: "button", class: "gate-btn primario", disabled: enviando ? "" : null,
          onclick: () => responder(gate.name, "aprobar") },
          siguiente ? `Aprobar y seguir a ${etapa(siguiente.name)}` : "Aprobar"),
        el("button", { type: "button", class: "gate-btn", onclick: () => { notaAbierta = true; render(); document.getElementById("gate-nota")?.focus(); } }, "Pedir cambios"),
        el("button", { type: "button", class: "gate-link", disabled: enviando ? "" : null, onclick: () => responder(gate.name, "detener") }, "Detener"),
      ),
    errorRespuesta ? el("p", { class: "gate-error", role: "alert" }, errorRespuesta) : null,
  );
}

// ---------------------------------------------------------------------------
// the sheet: top bar, storyboard panels, technical detail
// ---------------------------------------------------------------------------

function renderBarra(s) {
  const i = s.stages.findIndex((x) => x.status === "awaiting_human" || x.status === "in_progress");
  const actual = i >= 0 ? i : s.stages.filter((x) => x.status === "completed").length - 1;
  const st = s.stages[Math.max(0, actual)];
  const spent = s.cost?.total_spent_usd;
  return el("header", { class: "barra" },
    el("a", { class: "barra-volver", href: "/", "aria-label": "Volver a tus videos" }, icono("volver")),
    el("h1", { title: s.title }, s.title),
    st ? el("div", { class: "avance", title: s.stages.map((x) => etapa(x.name)).join(" · ") },
      el("span", { class: "avance-marcas", "aria-hidden": "true" }, s.stages.map((x) => el("i", {
        class: x.status === "completed" ? "hecha" : x.status === "awaiting_human" || x.status === "in_progress" ? "ahora" : "",
      }))),
      el("span", {}, `${etapa(st.name)} · ${Math.max(0, actual) + 1} de ${s.stages.length}`)) : null,
    spent != null ? el("span", { class: "barra-gasto" }, `Gasto ${fmtMoney(spent)}`) : null,
    renderThemeToggle(),
    el("a", {class:"mobile-review-jump",href:"#review-desk"},studioIcon("review"),"Revisión"),
  );
}

function selectWorkspaceStage(name) {
  selectedStage = name;
  workspaceView = "stage";
  const url = new URL(location.href);
  url.searchParams.set("stage", name);
  url.hash = "";
  history.replaceState(null,"",url);
  render();
  document.getElementById("stage-title")?.focus({preventScroll:true});
  if (matchMedia("(max-width:760px)").matches) document.getElementById("stage-panel")?.scrollIntoView({block:"start",behavior:"instant"});
}

function renderWorkspaceToolbar() {
  return el("div", {class:"workspace-toolbar",role:"group","aria-label":"Vista de producción"},
    ...[["stage","Contenido de etapa"],["viewer","Visor y storyboard"]].map(([id,label]) => el("button", {
      type:"button","data-workspace-view":id,"aria-pressed":String(workspaceView===id),
      onclick:()=>{workspaceView=id;render();document.querySelector(`[data-workspace-view="${id}"]`)?.focus({preventScroll:true});},
    }, label)));
}

function renderStageSheet(s) {
  const index = s.stages.findIndex(stage=>stage.name===selectedStage);
  const stage = s.stages[index];
  if (!stage) return el("section",{id:"stage-panel",class:"stage-sheet"},el("p",{class:"artifact-empty"},"Aún no hay etapas registradas para esta producción."));
  const status = {completed:"Completada",awaiting_human:"Por revisar",in_progress:"En producción",failed:"Requiere atención"}[stage.status] || "Pendiente";
  const names = artifactNamesForStage(stage);
  const available = names.filter(name=>Object.hasOwn(s.artifacts,name));
  const remembered = selectedArtifacts.get(stage.name);
  const name = available.includes(remembered) ? remembered : available[0];
  const panel = el("section",{id:"stage-panel",class:"stage-sheet","data-stage-name":stage.name,"aria-labelledby":"stage-title"},
    el("header",{class:"stage-sheet-header"},
      el("div",{},el("span",{class:"studio-eyebrow"},`ETAPA ${String(index+1).padStart(2,"0")} DE ${s.stages.length}`),
        el("h2",{id:"stage-title",tabindex:"-1"},etapa(stage.name))),
      el("span",{class:`stage-status status-${stage.status}`},status)),
    el("div",{class:"stage-sheet-meta"},
      el("span",{},stage.timestamp ? `Última actualización · ${new Date(stage.timestamp).toLocaleString("es-PE")}` : "Contenido de la producción"),
      stage.versions>0 ? el("span",{},`Versión ${stage.versions}`) : null));
  const host=el("div",{class:"stage-artifact-host"});
  if (available.length) {
    if (available.length > 1) panel.append(el("div",{class:"artifact-picker",role:"group","aria-label":"Documentos de la etapa"},
      available.map(key=>el("button",{type:"button","aria-pressed":String(key===name),
        onclick:()=>{selectedArtifacts.set(stage.name,key);render();
          document.querySelector(`.artifact-picker button[aria-pressed="true"]`)?.focus({preventScroll:true});}},artifactLabel(key)))));
    const ficha = renderArtifactForm(name,s.artifacts[name],`${projectId}:${stage.name}`);
    // Each stage is read as a picture first; the raw document stays one click away.
    const vista = stage.name === "scene_plan" && planos(s).length
      ? el("div", { class: "hoja-storyboard" }, cabeceraStoryboard(s, planos(s).length),
        el("div", { class: `planos planos-etapa${esVertical(s) ? " vertical" : ""}` }, planos(s).map((c, i) => plano(s, c, i + 1))))
      : vistaEtapa(stage.name, s, () => refresh().then(render));
    if (vista) {
      host.classList.add("host-escenas");
      host.append(vista, el("details", { class: "etapa-tecnico", open: fichaEscenasAbierta ? "" : null,
        ontoggle: (e) => { fichaEscenasAbierta = e.currentTarget.open; } }, el("summary", {}, "Detalle técnico"), ficha));
    } else host.append(ficha);
  } else {
    host.append(etapaVacia(s, stage, index, names));
  }
  panel.append(host,el("footer",{class:"stage-sheet-footer"},
    el("button",{type:"button",disabled:index<=0 ? "" : null,onclick:()=>selectWorkspaceStage(s.stages[index-1].name)},"← Etapa anterior"),
    el("span",{},"Lectura del JSON · Sin modificar archivos"),
    el("button",{type:"button",disabled:index>=s.stages.length-1 ? "" : null,onclick:()=>selectWorkspaceStage(s.stages[index+1].name)},"Siguiente etapa →")));
  return panel;
}

function renderStudioNav(s) {
  const labels = {completed: "Completada", in_progress: "En producción", awaiting_human: "Por revisar", failed: "Requiere atención"};
  const current = s.stages.find(stage => stage.status === "awaiting_human" || stage.status === "in_progress");
  return el("aside", {class: "studio-production-nav", "aria-label": "Etapas del proyecto"},
    el("a", {class: "project-library-link", href: "/"}, studioIcon("library"), "Biblioteca"),
    el("span", {class: "studio-eyebrow"}, "PRODUCCIÓN"), el("p", {class: "production-nav-title"}, s.title),
    el("span", {class: "studio-eyebrow"}, "ETAPAS"),
    el("nav", {}, s.stages.map((stage,index) => el("button", {type: "button", class: `project-stage step-${stage.status}`,
      "aria-current": stage.name === current?.name ? "step" : null,
      "aria-pressed": String(selectedStage === stage.name), "aria-controls": "stage-panel",
      onclick: () => { selectWorkspaceStage(stage.name); }},
      el("span", {class: "studio-step-number", "aria-hidden": "true"}, stage.status === "completed" ? "✓" : String(index+1).padStart(2,"0")),
      el("span", {}, el("b", {}, etapa(stage.name)), el("small", {}, labels[stage.status] || "Pendiente"))))),
    el("div", {class: "project-nav-foot"}, studioIcon("aperture"), el("span", {}, "OPENMONTAGE", el("small", {}, "Estudio local"))));
}

function renderReviewDesk(s) {
  const question = renderPregunta(s);
  const decisions = renderDecisions(s);
  const activity = renderActivity(s);
  return el("aside", {class: "studio-review-desk", id:"review-desk", "aria-label": "Revisión y actividad"},
    el("a",{class:"mobile-stage-return",href:"#stage-panel",onclick:event=>{event.preventDefault();workspaceView="stage";render();document.getElementById("stage-panel")?.scrollIntoView({block:"start"});}},"↑ Volver al contenido de la etapa"),
    el("div", {class: "desk-heading"}, el("span", {class: "studio-eyebrow"}, "SALA DE REVISIÓN"), studioIcon("review")),
    s.stages.some(stage=>stage.status==="awaiting_human") ? el("p",{class:"desk-stage-context"},"Revisión pendiente · "+etapa(s.stages.find(stage=>stage.status==="awaiting_human").name)) : null,
    question || el("div", {class: "desk-idle"}, el("h2", {}, "Todo en su momento."),
      el("p", {}, "Las solicitudes de aprobación aparecerán aquí cuando una etapa necesite tu revisión.")),
    el("div", {class: "desk-facts"},
      el("div", {}, el("span", {}, "Etapas completadas"), el("b", {}, `${s.stages.filter(stage => stage.status === "completed").length} / ${s.stages.length}`)),
      s.cost ? el("div", {}, el("span", {}, "Gasto registrado"), el("b", {}, fmtMoney(s.cost.total_spent_usd))) : null),
    decisions, activity,
  );
}

function renderStudioOverview(s) {
  const scenes = s.storyboard?.scenes?.length || s.artifacts.script?.sections?.length || 0;
  return el("section", {class: "production-overview", "aria-label": "Resumen de producción"},
    el("div", {class: "production-heading"},
      el("div", {}, el("span", {class: "studio-eyebrow"}, "LA MESA DE PRODUCCIÓN"),
        el("h2", {}, "Visor de producción")),
      el("span", {class: "production-scenes"}, `${scenes} plano${scenes === 1 ? "" : "s"} en el storyboard`)),

  );
}

function esVertical(s) {
  const r = s.artifacts.render_report?.outputs?.[0]?.resolution;
  if (r) {
    const [w, h] = r.split("x").map(Number);
    return h > w;
  }
  const p = s.artifacts.proposal_packet;
  const c = p?.concept_options?.find((x) => x.id === p.selected_concept?.concept_id);
  const encuadre = s.artifacts.scene_plan?.scenes?.[0]?.framing || "";
  return /vertical|9:16|reel/i.test(`${c?.visual_approach || ""} ${encuadre}`);
}

function planos(s) {
  if (s.storyboard?.scenes?.length) return s.storyboard.scenes;
  return (s.artifacts.script?.sections || []).map((x) => ({
    id: x.id, audio: [], start_seconds: x.start_seconds, end_seconds: x.end_seconds, narration: x.text,
    description: x.enhancement_cues?.[0]?.description || x.label || "",
  }));
}

let avisoPlano = "";

// Etapas que el viewer ya pidió al agente: el botón no se ofrece dos veces mientras arranca.
const etapasPedidas = new Set();

// Una etapa sin contenido no es un callejón: dice qué falta y deja pedirla al agente.
function etapaVacia(s, stage, index, names) {
  const nombre = etapa(stage.name);
  const caja = el("div", { class: "stage-no-artifact" }, studioIcon("film"));
  const anterior = s.stages.slice(0, index).find((x) => x.status !== "completed");
  if (stage.status !== "pending") {
    caja.append(el("h3", {}, "Todavía no hay un documento disponible"),
      el("p", {}, "Cuando el agente guarde el contenido de esta etapa, aparecerá aquí como una ficha de lectura."));
  } else if (anterior) {
    caja.append(el("h3", {}, `Antes va ${etapa(anterior.name)}`),
      el("p", {}, `Las etapas se hacen en orden. ${nombre} empieza cuando ${etapa(anterior.name)} esté lista.`),
      el("button", { type: "button", class: "gate-btn etapa-accion", onclick: () => selectWorkspaceStage(anterior.name) }, `Ir a ${etapa(anterior.name)}`));
  } else if (!s.agente_conectado) {
    caja.append(el("h3", {}, `Sigue ${nombre}`),
      el("p", {}, "Esta etapa la prepara tu agente. Instala DeepSeek Harness para que pueda continuar la producción."));
  } else {
    const gasta = ["assets", "compose"].includes(stage.name)
      ? "Aquí se generan archivos: además del agente, puede usar saldo de tus servicios de voz, música o video."
      : "Solo usa saldo de tu agente; todavía no se genera voz, música ni video.";
    const aviso = el("p", { class: "etapa-aviso", role: "status" });
    const pedida = etapasPedidas.has(stage.name);
    const boton = el("button", { type: "button", class: "gate-btn primario etapa-accion", disabled: pedida ? "" : null },
      pedida ? "Tu agente ya está en eso…" : `Empezar ${nombre} con tu agente`);
    boton.addEventListener("click", async () => {
      boton.disabled = true;
      boton.textContent = "Enviando a tu agente…";
      try {
        const res = await fetch(`/api/project/${encodedProjectId}/agente/mensaje`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ texto: `Continúa la producción con la etapa «${nombre}» (${stage.name}). Al terminarla, detente y espera mi aprobación en el tablero.` }),
        });
        if (!res.ok) throw new Error((await res.json()).detail || "No se pudo enviar");
        etapasPedidas.add(stage.name);
        boton.textContent = "Tu agente ya está en eso…";
        aviso.textContent = "Mira su avance en la barra de abajo. El contenido aparecerá aquí al terminar.";
      } catch (err) {
        boton.disabled = false;
        boton.textContent = `Empezar ${nombre} con tu agente`;
        aviso.textContent = `${err.message}. Inténtalo otra vez.`;
      }
    });
    caja.append(el("h3", {}, `Sigue ${nombre}`),
      el("p", {}, `Tu agente la prepara y la deja aquí para que la revises. ${gasta}`), boton, aviso);
    if (pedida) aviso.textContent = "Mira su avance en la barra de abajo. El contenido aparecerá aquí al terminar.";
  }
  if (names.length) caja.append(el("p", { class: "artifact-expected" }, `Documento esperado: ${names.map(artifactLabel).join(", ")}`));
  return caja;
}

async function pedirCambioPlano(s, card, n, nota) {
  const res = await fetch(`/api/project/${encodedProjectId}/agente/mensaje`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto: `En el plano ${n} (${card.id}) cambia esto: ${nota}` }),
  });
  if (!res.ok) throw new Error((await res.json()).detail || "No se pudo enviar");
}

function abrirPlano(s, card, n) {
  const a = card.start_seconds ?? 0;
  const b = card.end_seconds ?? a;
  const vista = s.media.renders.length
    ? el("img", { class: "pd-imagen", alt: card.description || "", src: conVersion(`/frame/${encodedProjectId}?t=${(a + (b - a) * 0.72).toFixed(2)}&w=960`) })
    : el("div", { class: `boceto-hoja grande${esVertical(s) ? " vertical" : ""}` },
      el("span", {}, `Plano ${n}`), card.narration ? el("p", {}, card.narration) : null, el("em", {}, "Boceto: aún no hay imagen"));
  const animacion = /anim/i.test(s.pipeline?.pipeline_type || "") || card.type === "animation";
  const cebolla = s.media.renders.length && animacion && b - a >= 0.4
    ? el("figure", { class: "pd-cebolla" }, el("img", { alt: `Piel de cebolla del plano ${n}`,
        src: conVersion(`/cebolla/${encodedProjectId}?a=${a.toFixed(2)}&b=${b.toFixed(2)}&n=6&w=640`) }),
      el("figcaption", {}, "Piel de cebolla: 6 momentos del plano, uno sobre otro. Lo que se ve repetido es lo que se mueve."))
    : null;
  const rapido = (texto, pedido) => el("button", { type: "button", class: "gate-btn", onclick: async (e) => {
    e.currentTarget.disabled = true;
    estado.textContent = "Enviando a tu agente…";
    try { await pedirCambioPlano(s, card, n, pedido); closeModal(); }
    catch (err) { e.currentTarget.disabled = false; estado.textContent = `${err.message}. Inténtalo otra vez.`; }
  } }, texto);
  const dato = (titulo, texto) => (texto ? el("div", { class: "pd-dato" }, el("b", {}, titulo), el("p", {}, texto)) : null);
  const nota = el("textarea", { class: "gate-nota", id: "pd-nota", rows: "3", maxlength: "1500",
    placeholder: "Ejemplo: que la taza aparezca desde el inicio" });
  const estado = el("p", { class: "pd-aviso", role: "status" });
  const enviar = el("button", { type: "button", class: "gate-btn primario", onclick: async () => {
    if (!nota.value.trim()) { estado.textContent = "Escribe qué quieres cambiar."; nota.focus(); return; }
    enviar.disabled = true;
    estado.textContent = "Enviando a tu agente…";
    try {
      await pedirCambioPlano(s, card, n, nota.value.trim());
      closeModal();
    } catch (err) {
      enviar.disabled = false;
      estado.textContent = `${err.message}. Tu texto sigue aquí: inténtalo otra vez.`;
    }
  } }, "Enviar al agente");
  modal.innerHTML = "";
  modal.append(el("section", { class: "plano-detalle", role: "dialog", "aria-modal": "true", "aria-labelledby": "pd-titulo" },
    el("div", { class: "pd-vista" }, vista, cebolla),
    el("div", { class: "pd-info" },
      el("header", {},
        el("h2", { id: "pd-titulo" }, `Plano ${n}`), el("span", {}, `${fmtDuration(a)}–${fmtDuration(b)}`),
        el("button", { type: "button", class: "pd-cerrar", "aria-label": "Cerrar", onclick: closeModal }, icono("cerrar"))),
      dato("Texto", card.narration), dato("Qué se ve", card.description),
      dato("Movimiento", card.movement), dato("Encuadre", card.framing),
      el("label", { for: "pd-nota" }, "¿Quieres cambiar algo de este plano?"), nota,
      el("div", { class: "pd-acciones" }, enviar,
        rapido("Acortar este plano", "acórtalo 1 segundo y ajusta los demás planos"),
        rapido("Quitar este plano", "quítalo del video y ajusta los tiempos")), estado)));
  modal.classList.add("open");
  modal.querySelector(".pd-cerrar").focus();
}

function plano(s, card, n) {
  const a = card.start_seconds ?? 0;
  const b = card.end_seconds ?? a;
  const cuadro = el("div", { class: "plano-cuadro" });
  if (s.media.renders.length) {
    const img = el("img", { loading: "lazy", alt: card.description || "",
      src: conVersion(`/frame/${encodedProjectId}?t=${(a + (b - a) * 0.72).toFixed(2)}&w=480`) });
    img.onerror = () => { img.remove(); cuadro.classList.add("boceto"); };
    cuadro.append(img);
  } else {
    cuadro.classList.add("boceto");
    cuadro.append(el("div", { class: `boceto-hoja${esVertical(s) ? " vertical" : ""}` },
      el("span", {}, `Plano ${n}`), card.narration ? el("p", {}, card.narration) : null, el("em", {}, "Boceto")));
  }
  // The frame opens the shot's detail; the film button inside it still jumps the video.
  cuadro.setAttribute("role", "button");
  cuadro.setAttribute("tabindex", "0");
  cuadro.setAttribute("aria-label", `Ver detalle del plano ${n}`);
  // In the viewer the film button jumps the video; everywhere else the whole frame opens the detail.
  const abrir = (event) => {
    if (event.target.closest(".shot-select") && document.querySelector(".hoja-video")) return;
    abrirPlano(s, card, n);
  };
  cuadro.addEventListener("click", abrir);
  cuadro.addEventListener("keydown", (event) => {
    if (event.target === cuadro && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); abrir(event); }
  });
  if (s.media.renders.length) {
    cuadro.append(el("button", {type: "button", class: "shot-select", "aria-label": `Ver plano ${n} desde ${fmtDuration(a)}`,
      "aria-pressed": String(selectedShot === card.id), onclick: () => {
        selectedShot = card.id;
        const video = document.querySelector(".hoja-video");
        if (video) {
          video.currentTime = a;
          const caption = document.getElementById("shot-caption");
          if (caption) caption.textContent = `Plano ${n} · ${fmtDuration(a)}–${fmtDuration(b)}`;
        }
        document.querySelectorAll(".shot-select").forEach(button => button.setAttribute("aria-pressed", String(button.getAttribute("aria-label") === `Ver plano ${n} desde ${fmtDuration(a)}`)));
      }}, studioIcon("film")));
  }
  const voz = card.audio.find((x) => x.exists !== false && (x.type === "narration" || x.type === "audio"));
  const notas = notasPlano(s.artifacts.scene_plan?.scenes?.find((x) => x.id === card.id));
  return el("article", { class: "plano" },
    el("span", { class: "plano-numero", "aria-hidden": "true" }, n),
    cuadro,
    el("div", { class: "plano-info" },
      el("p", { class: "plano-tc" }, tiempoPlano(a)),
      el("div", { class: "plano-cabeza" },
        el("b", {}, `Plano ${n}`),
        el("span", {}, `${fmtDuration(a)}–${fmtDuration(b)}`),
        el("button", { type: "button", class: "plano-detalle-btn", onclick: () => abrirPlano(s, card, n) }, "Detalle"),
        voz ? el("button", { type: "button", class: "plano-voz", "aria-label": `Escuchar voz del plano ${n}`,
          onclick: () => { player.src = mediaURL(s.project_id, voz.path); player.play().catch(() => {}); } }, icono("play")) : null,
      ),
      card.narration ? el("p", { class: "plano-voz-texto" }, card.narration) : null,
      card.description ? el("p", { class: "plano-accion" }, el("b", {}, "Acción. "), card.description) : null,
      notas.map(([k, v]) => el("p", { class: "plano-accion" }, el("b", {}, `${k}. `), v)),
    ),
  );
}

function videoHoja(s) {
  const r = s.media.renders[0];
  if (!r) return null;
  const src = mediaURL(s.project_id, r.path);
  const prev = document.querySelector(".hoja-video");
  if (prev && prev.getAttribute("src") === src) return prev;
  // preload="none": a waiting video must not hold a connection.
  return el("video", { class: "hoja-video", src, controls: "", preload: "none",
    poster: conVersion(`/frame/${encodedProjectId}?t=1&w=720`) });
}

function renderPropuesta(s) {
  const p = s.artifacts.proposal_packet;
  const ideas = p?.concept_options || [];
  if (!ideas.length) return renderApprovalReview(s);
  const elegida = p.selected_concept?.concept_id;
  return el("main", { class: "propuesta" }, ideas.map((c) => el("article", { class: `idea${c.id === elegida ? " elegida" : ""}` },
    c.id === elegida ? el("span", { class: "idea-marca" }, "Recomendada") : null,
    el("h2", {}, c.title),
    el("p", { class: "idea-gancho" }, c.hook),
    el("p", {}, c.visual_approach),
    c.target_duration_seconds ? el("p", { class: "idea-dato" }, `${c.target_duration_seconds} s`) : null,
  )));
}

function renderHoja(s) {
  const gate = s.stages.find((x) => x.status === "awaiting_human");
  if (gate && (gate.name === "proposal" || gate.name === "idea")) return renderPropuesta(s);
  const lista = planos(s);
  if (!lista.length) return renderApprovalReview(s) || renderFoundMedia(s) || el("p", { class: "hoja-vacia" }, "El storyboard aparecerá aquí cuando exista el guion.");
  const video = videoHoja(s);
  const vertical = esVertical(s);
  const screen = video ? el("div", {class: "studio-screen"},
    el("div", {class: "screen-toolbar"}, el("span", {class: "studio-screen-label"}, studioIcon("film"), "VISOR DE PRODUCCIÓN"),
      el("span", {id: "play-state"}, "Vista previa")),
    video,
    el("div", {class: "screen-caption"}, el("span", {id: "shot-caption", "aria-live": "polite"}, "Video de la producción"),
      el("span", {}, s.artifacts.render_report?.outputs?.[0]?.resolution || "Archivo original"))) : null;
  if (video && !video.dataset.studioBound) {
    video.dataset.studioBound="true";
    video.addEventListener("play", () => { const label=document.getElementById("play-state"); if(label)label.textContent="Reproduciendo"; });
    video.addEventListener("pause", () => { const label=document.getElementById("play-state"); if(label)label.textContent="En pausa"; });
  }
  return el("main", { class: `hoja${video ? " con-video" : ""}${vertical ? " vertical" : ""}` },
    screen,
    el("div", {class: "storyboard-heading"}, el("h3", {}, "Storyboard"), el("span", {}, `${lista.length} planos · Guion y encuadres`)),
    el("div", { class: "planos" }, lista.map((c, i) => plano(s, c, i + 1))),
  );
}

function renderTecnico(s) {
  const abierto = tecnicoAbierto;
  const drawer = renderDrawer(s);
  return el("details", { class: "tecnico", open: abierto ? "" : null,
    ontoggle: (e) => { tecnicoAbierto = e.currentTarget.open; } },
    el("summary", {}, "Detalle técnico"),
    renderRail(s),
    drawer,
    renderReplayBar(state),
    renderDecisions(s),
    renderActivity(s),
  );
}

// ---------------------------------------------------------------------------
// replay — scrub a completed run from its timestamps
// ---------------------------------------------------------------------------

// Python writers emit tz-aware UTC isoformat, but treat tz-naive strings as
// UTC too — mixing local-parsed and UTC-parsed timestamps would skew replay
// ordering by the user's UTC offset.
const ts = (iso) => {
  if (!iso) return null;
  let s = String(iso);
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) s += "Z";
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
};

function replayBounds(s) {
  const moments = [];
  for (const st of s.stages) {
    for (const h of st.history_entries || []) {
      const t = ts(h.timestamp);
      if (t) moments.push(t);
    }
  }
  for (const ev of s.events || []) {
    const t = ts(ev.ts);
    if (t) moments.push(t);
  }
  if (moments.length < 2) return null;
  return { t0: Math.min(...moments), t1: Math.max(...moments) };
}

function stateAt(s, T) {
  const view = structuredClone(s);
  for (const st of view.stages) {
    const past = (st.history_entries || []).filter((h) => ts(h.timestamp) != null && ts(h.timestamp) <= T);
    if (!past.length) {
      st.status = "pending"; st.review = null; st.timestamp = null;
      st.gate_skipped = false; st.partial_progress = null;
    } else {
      const cur = past[past.length - 1];
      st.status = cur.status || "pending";
      st.timestamp = cur.timestamp;
    }
  }
  view.events = (view.events || []).filter((ev) => ts(ev.ts) != null && ts(ev.ts) <= T);

  // Storyboard: visuals appear as their scene finishes (events) or when the
  // assets stage has completed as of T (legacy runs without events).
  if (view.storyboard) {
    const assetsStage = view.stages.find((x) => x.name === "assets");
    const assetsDone = assetsStage && assetsStage.status === "completed";
    const finished = new Set();
    const startedNow = new Map();
    for (const ev of view.events) {
      if (!ev.scene_id) continue;
      if (ev.event === "finish") { finished.add(ev.scene_id); startedNow.delete(ev.scene_id); }
      else if (ev.event === "start") startedNow.set(ev.scene_id, ev);
      else if (ev.event === "error") startedNow.delete(ev.scene_id);
    }
    const scenePlanStage = view.stages.find((x) => x.name === "scene_plan");
    const scenePlanDone = scenePlanStage && ["completed", "awaiting_human"].includes(scenePlanStage.status);
    if (!scenePlanDone) {
      view.storyboard = null;
    } else {
      for (const card of view.storyboard.scenes) {
        const visible = assetsDone || finished.has(card.id);
        if (!visible) { card.visual = null; card.takes = []; card.audio = []; }
        card.generating = startedNow.has(card.id);
        card.generating_tool = (startedNow.get(card.id) || {}).tool;
      }
    }
  }
  // Final artifacts hide until their stage happened — for every project
  // shape, storyboard or not (a degraded run must not show the finished
  // movie before its stages ran).
  const scriptStage = view.stages.find((x) => x.name === "script");
  if (!(scriptStage && ["completed", "awaiting_human"].includes(scriptStage.status))) {
    delete view.artifacts.script;
  }
  const composeStage = view.stages.find((x) => x.name === "compose");
  if (!(composeStage && composeStage.status === "completed")) {
    view.media.renders = [];
  }
  return view;
}

function renderReplayBar(s) {
  const bounds = replayBounds(s);
  if (!bounds) return null;
  if (!replay) {
    // collapsed: just the entry button
    return el("div", { class: "replay-bar", style: "justify-content:flex-end" },
      el("span", { class: "rp-time" }, "repasa toda la producción"),
      el("span", { class: "rp-btn", onclick: startReplay }, "Repasar"));
  }
  const pos = (replay.t - replay.t0) / Math.max(1, replay.t1 - replay.t0);
  const timeLabel = el("span", { class: "rp-time" },
    new Date(replay.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  const setT = (value) => {
    replay.t = replay.t0 + (Number(value) / 1000) * (replay.t1 - replay.t0);
    timeLabel.textContent = new Date(replay.t)
      .toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  };
  return el("div", { class: "replay-bar" },
    el("span", { class: "rp-btn", onclick: toggleReplayPlay }, replay.playing ? "❚❚" : "▶"),
    el("input", {
      type: "range", min: "0", max: "1000", value: String(Math.round(pos * 1000)),
      // A full render() would destroy this slider mid-drag: while dragging,
      // only pause + track the time label; re-render the board on release.
      onpointerdown: () => { replay.playing = false; },
      oninput: (e) => setT(e.target.value),
      onchange: (e) => { setT(e.target.value); render(); },
    }),
    timeLabel,
    el("span", { class: "rp-btn", onclick: stopReplay }, "✕ LIVE"),
  );
}

let replayTimer = null;

function startReplay() {
  const bounds = replayBounds(state);
  if (!bounds) return;
  replay = { ...bounds, t: bounds.t0, playing: true };
  document.body.classList.add("replaying");
  scheduleTick();
  render();
}

function stopReplay() {
  replay = null;
  clearTimeout(replayTimer);
  document.body.classList.remove("replaying");
  render();
}

function toggleReplayPlay() {
  if (!replay) return;
  replay.playing = !replay.playing;
  if (replay.playing) scheduleTick();
  render();
}

function scheduleTick() {
  // Single pending tick, ever — rapid pause/play must not stack chains.
  clearTimeout(replayTimer);
  replayTimer = setTimeout(tickReplay, 100);
}

function tickReplay() {
  if (!replay || !replay.playing) return;
  // A full run replays in ~20 seconds regardless of real duration
  // (10 renders/second — full re-render per tick, keep it modest).
  const step = (replay.t1 - replay.t0) / 200;
  replay.t = Math.min(replay.t1, replay.t + step);
  if (replay.t >= replay.t1) replay.playing = false;
  render();
  if (replay.playing) scheduleTick();
}

// ---------------------------------------------------------------------------
// page assembly
// ---------------------------------------------------------------------------

function render() {
  if (!state) return;
  const priorStage = document.getElementById("stage-panel")?.dataset.stageName;
  const priorDocument = document.querySelector(".artifact-form")?.dataset.documentName;
  const scrollPositions = new Map([".artifact-content",".artifact-json",".studio-viewer-scroll",".studio-review-desk",".studio-production-nav"].map(selector=>[selector,document.querySelector(selector)?.scrollTop || 0]));
  const s = replay ? stateAt(state, replay.t) : state;
  document.title = `Backlot — ${s.title}`;
  document.body.classList.toggle("first", firstPaint);
  firstPaint = false;
  if (!replay) {
    // A new question moves the workspace to its stage, so reviewing never needs a click.
    const pide = s.stages.find(stage=>stage.status==="awaiting_human")?.name || null;
    // Not on first paint: a link to ?stage=… must open the stage it names.
    if (pide && etapaQuePide !== undefined && pide !== etapaQuePide) { selectedStage = pide; workspaceView = "stage"; }
    etapaQuePide = pide;
    if (!s.stages.some(stage=>stage.name===selectedStage)) {
      const requested = new URLSearchParams(location.search).get("stage");
      selectedStage = s.stages.find(stage=>stage.name===requested)?.name
        || s.stages.find(stage=>stage.status==="awaiting_human" || stage.status==="in_progress")?.name
        || [...s.stages].reverse().find(stage=>stage.status==="completed")?.name || s.stages[0]?.name || null;
    }
    const hoja = workspaceView === "viewer" ? renderHoja(s) : null;
    app.innerHTML = "";
    app.append(renderBarra(s));
    document.body.classList.add("studio-project");
    document.body.classList.toggle("stage-view",workspaceView==="stage");
    const workspace = el("div", {class: "studio-workspace"});
    const center = el("section", {class: "studio-work", "aria-label": "Contenido de producción"});
    center.append(renderWorkspaceToolbar());
    if (workspaceView === "stage") center.append(renderStageSheet(s));
    else {
      const viewer=el("div",{class:"studio-viewer-scroll"});
      viewer.append(renderStudioOverview(s));
      if (hoja) viewer.append(hoja);
      viewer.append(renderTecnico(s));
      center.append(viewer);
    }
    workspace.append(renderStudioNav(s), center, renderReviewDesk(s));
    app.append(workspace);
    const sameDocument = priorStage === selectedStage && priorDocument === document.querySelector(".artifact-form")?.dataset.documentName;
    for (const [selector,position] of scrollPositions) {
      if (selector.startsWith(".artifact") && !sameDocument) continue;
      const node = document.querySelector(selector);
      if (node) node.scrollTop = position;
    }
    revealStudio(app, ".studio-production-nav, .stage-sheet, .production-overview, .hoja, .studio-review-desk");
    return;
  }
  document.body.classList.remove("studio-project", "stage-view");
  app.innerHTML = "";
  app.append(renderSlate(s));
  app.append(renderRail(s));
  const replayBar = renderReplayBar(state);
  if (replayBar) app.append(replayBar);
  const drawer = renderDrawer(s);
  if (drawer) app.append(drawer);
  const noState = renderNoState(s);
  if (noState) app.append(noState);

  const main = el("div", { class: "main-col" });
  const approvalReview = renderApprovalReview(s);
  if (approvalReview) main.append(approvalReview);
  const script = renderScriptCard(s);
  if (script) main.append(script);
  const aside = el("aside", {});
  const decisions = renderDecisions(s);
  const activity = renderActivity(s);
  if (decisions) aside.append(decisions);
  if (activity) aside.append(activity);

  // Media sections live INSIDE the main column so a tall decisions rail
  // never pushes them below the fold — the column flows beside the rail.
  const storyboard = renderStoryboard(s);
  const found = renderFoundMedia(s);
  const renders = s.stages.some((x) => x.name === "publish" && x.status === "awaiting_human") && !replay ? null : renderRenders(s);

  if (approvalReview || script || decisions || activity) {
    for (const section of [storyboard, found, renders]) {
      if (section) main.append(section);
    }
    const hasAside = Boolean(decisions || activity);
    app.append(el("div", { class: `board${hasAside ? "" : " solo"}` }, main, hasAside ? aside : null));
  } else {
    for (const section of [storyboard, found, renders]) {
      if (section) app.append(section);
    }
  }
}

// Defensive normalization (F-02): the server contract guarantees these
// fields, but a sparse/legacy payload must degrade, never crash the board.
function normalize(s) {
  s.pipeline = s.pipeline || { pipeline_type: "unknown", stages: [], known: false };
  s.stages = Array.isArray(s.stages) ? s.stages : [];
  for (const stage of s.stages) {
    stage.produces = Array.isArray(stage.produces) ? stage.produces : [];
  }
  s.artifacts = s.artifacts || {};
  s.media = s.media || {};
  s.media.renders = Array.isArray(s.media.renders) ? s.media.renders : [];
  s.media.snapshots = Array.isArray(s.media.snapshots) ? s.media.snapshots : [];
  s.media.music = Array.isArray(s.media.music) ? s.media.music : [];
  s.events = Array.isArray(s.events) ? s.events : [];
  if (s.storyboard && Array.isArray(s.storyboard.scenes)) {
    for (const c of s.storyboard.scenes) {
      c.takes = Array.isArray(c.takes) ? c.takes : [];
      c.audio = Array.isArray(c.audio) ? c.audio : [];
      c.required_assets = Array.isArray(c.required_assets) ? c.required_assets : [];
    }
  } else {
    s.storyboard = null;
  }
  return s;
}

async function refresh() {
  const data = await getJSON(`/api/project/${encodeURIComponent(projectId)}/state`);
  const firma = JSON.stringify(data);
  if (firma === ultimaFirma) return;
  ultimaFirma = firma;
  state = normalize(data);
  fijarVersion(data.version_medios);
  // Don't rebuild under the viewer: they are typing, watching or listening.
  // The change is not lost: it is painted as soon as they stop.
  if (ocupadoElViewer()) { repintarPendiente = true; return; }
  repintarPendiente = false;
  render();
}

let repintarPendiente = false;
function ocupadoElViewer() {
  return document.activeElement?.id === "gate-nota"
    || [...document.querySelectorAll("video, audio")].some((m) => !m.paused && !m.ended);
}
function repintarSiQuedoPendiente() {
  // Wait a tick: "pause" also fires while seeking and right before "ended".
  setTimeout(() => {
    if (!repintarPendiente || ocupadoElViewer()) return;
    repintarPendiente = false;
    render();
  }, 400);
}
for (const evento of ["pause", "ended", "focusout"]) document.addEventListener(evento, repintarSiQuedoPendiente, true);

refresh().catch((err) => {
  app.innerHTML = "";
  app.append(el("div", { class: "empty", style: "margin-top:80px" },
    el("div", { class: "big" }, "PROJECT NOT FOUND"),
    el("div", {}, String(err))));
});
// ?static=1 disables the live feed (screenshots, static exports).
if (!new URLSearchParams(location.search).has("static")) {
  subscribe(() => refresh().catch(console.error));
}
