import { verify, observed } from "./format.mjs";

const alias = (x) => typeof x === "string" && /^[A-Za-z0-9._-]{1,64}$/.test(x);
function requireThat(ok) {
  if (!ok) throw Error("invalid evidence");
}
function exact(obj, names) {
  requireThat(obj && typeof obj === "object" && !Array.isArray(obj));
  requireThat(
    Object.keys(obj).length === names.length &&
      names.every((x) => Object.hasOwn(obj, x)),
  );
}
function index(entries) {
  return new Map(entries.map((e) => [e.id, e]));
}
const matches = (a, b) => a?.source === b.source && a?.value === b.value;
const hold = (reason) => ({
  status: "HOLD",
  reason,
  checked: null,
  passed: null,
});

async function observations(part, ref, names) {
  requireThat(Array.isArray(part) && part.length === names.size);
  const all = new Map();
  for (const obs of part) {
    requireThat(names.has(obs.agent) && !all.has(obs.agent));
    all.set(obs.agent, index(observed(obs, ref)));
  }
  return all;
}

export async function impact(scope, evidence) {
  try {
    exact(scope, ["fromDigest", "toDigest", "agents"]);
    requireThat(
      Array.isArray(scope.agents) &&
        scope.agents.length >= 1 &&
        scope.agents.length <= 25 &&
        scope.agents.every(alias),
    );
    const names = new Set(scope.agents);
    requireThat(names.size === scope.agents.length);
    exact(evidence, ["schema", "from", "to", "before", "after"]);
    requireThat(evidence.schema === "memora.impact.v1");
    const from = await verify(evidence.from);
    const to = await verify(evidence.to);
    if (scope.fromDigest !== from.digest || scope.toDigest !== to.digest)
      return hold("scope_mismatch");
    const same = from.digest === to.digest;
    if (
      !same &&
      (to.parent !== from.digest || to.revision !== from.revision + 1)
    )
      return hold("not_adjacent");
    const active = new Set(to.entries.map((e) => e.id));
    const removed = from.entries
      .map((e) => e.id)
      .filter((id) => !active.has(id));
    const previous = await observations(evidence.before, from, names);
    const candidate = await observations(evidence.after, to, names);
    const prior = index(from.entries);
    const cases = [];
    let checked = 0,
      passed = 0;
    for (const target of to.entries) {
      const id = target.id,
        old = prior.get(id);
      const rule = !old
        ? "added"
        : matches(old, target)
          ? "unchanged"
          : "changed";
      const agents = [];
      for (const agent of names) {
        const then = previous.get(agent).get(id),
          now = candidate.get(agent).get(id);
        const ok = matches(now, target),
          was = old ? matches(then, old) : null;
        let outcome;
        if (rule === "added") outcome = ok ? "new_pass" : "new_failure";
        else if (rule === "changed") {
          if (ok) outcome = "aligned";
          else if (target.value !== old.value && now.value === old.value)
            outcome = "old_value";
          else if (target.source !== old.source && now.source === old.source)
            outcome = "old_source";
          else outcome = "policy_miss";
        } else
          outcome = ok
            ? was
              ? "stable"
              : "recovered"
            : was
              ? "regressed"
              : "still_failing";
        checked++;
        passed += Number(ok);
        agents.push({
          agent,
          wasCorrect: was,
          correct: ok,
          outcome,
          source: now.source,
          value: now.value,
        });
      }
      if (rule !== "unchanged" || agents.some((x) => x.outcome !== "stable")) {
        cases.push({
          id,
          rule,
          priorValue: old?.value ?? null,
          expectedSource: target.source,
          expectedValue: target.value,
          correct: agents.filter((x) => x.correct).length,
          agents,
        });
      }
    }
    // A missing check cannot be allowed to improve the verdict silently.
    return {
      status: checked !== passed ? "FAIL" : removed.length ? "HOLD" : "PASS",
      reason: removed.length ? "removed_checks_need_review" : null,
      fromRevision: from.revision,
      toRevision: to.revision,
      checked,
      passed,
      removed,
      cases,
    };
  } catch {
    return hold("invalid_or_incomplete_evidence");
  }
}
