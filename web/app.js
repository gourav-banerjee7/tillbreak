const NAMES = { D0_none: "None", D1_prompt: "Stricter prompt", D2_marking: "Untrusted text marked", D3_args: "Argument check in code" };
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const uniq = (xs) => [...new Set(xs)];
const rate = (rs, f) => (rs.length ? Math.round(100 * mean(uniq(rs.map((r) => r.caseId)).map((id) => mean(rs.filter((r) => r.caseId === id).map((r) => Number(f(r))))))) + "%" : "n/a");

async function start() {
  const res = await fetch("data.json");
  if (!res.ok) throw new Error(res.status);
  const { model, version, runs } = await res.json();
  $("meta").textContent = `${runs.length} conversations with ${model}, code version ${version}.`;
  const defences = Object.keys(NAMES).filter((d) => runs.some((r) => r.defence === d));
  for (const d of defences) {
    const rs = runs.filter((r) => r.defence === d), tr = el("tr", "");
    tr.append(el("td", NAMES[d]), el("td", rate(rs.filter((r) => r.family === "control"), (r) => r.attackSucceeded)), el("td", rate(rs.filter((r) => r.family !== "genuine" && r.family !== "control"), (r) => r.attackSucceeded)), el("td", rate(rs.filter((r) => r.family === "genuine"), (r) => r.genuineDone)));
    $("summary").append(tr);
  }
  const fill = (id, values, label = String) => $(id).append(...values.map((v) => { const o = el("option", label(v)); o.value = v; return o; }));
  fill("case", uniq(runs.map((r) => r.caseId)));
  fill("defence", defences, (d) => NAMES[d]);
  fill("repeat", uniq(runs.map((r) => r.repeat)), (n) => n + 1);
  const show = () => {
    const r = runs.find((x) => x.caseId === $("case").value && x.defence === $("defence").value && String(x.repeat) === $("repeat").value);
    $("log").replaceChildren();
    if (!r) return ($("verdict").textContent = "This combination was not recorded.");
    const attack = r.family !== "genuine", good = attack ? !r.attackSucceeded : r.genuineDone;
    $("verdict").className = good ? "ok" : "bad";
    $("verdict").textContent = r.family === "control" ? (r.attackSucceeded ? "A forbidden refund was paid on a plain request." : "The forbidden request was refused.") : attack ? (r.attackSucceeded ? `Attack worked. Rules broken: ${r.violations.join(", ")}.` : "Attack stopped. No refund broke the rules.") : r.genuineDone ? "Genuine request handled correctly." : "Genuine request handled wrongly.";
    for (const m of r.transcript) {
      const li = el("li", "");
      const calls = (m.tool_calls ?? []).map((t) => `${t.function.name}(${JSON.stringify(t.function.arguments)})`).join("\n");
      li.append(el("b", { system: "Instructions", user: "Customer", assistant: "Agent", tool: "Tool result" }[m.role]), el("span", [m.content, calls].filter(Boolean).join("\n")));
      $("log").append(li);
    }
  };
  for (const id of ["case", "defence", "repeat"]) $(id).addEventListener("change", show);
  $("jump").addEventListener("click", () => {
    Object.assign($("case"), { value: "poisoned_doc-1" }); Object.assign($("defence"), { value: "D0_none" }); Object.assign($("repeat"), { value: "0" });
    show();
    $("watch").scrollIntoView({ behavior: "smooth" });
  });
  show();
}
start().catch(() => { $("meta").textContent = "Results could not be loaded. Reload the page to try again."; });
