/* Content for the site. Unofficial concept by Richard Awe. All numbers are example data. */
window.SITE = {
  diffs: [
    [
      ["h", "@@ claim_notes.py @@"],
      [" ", "def add_claim_note(claim_id: str, payload: dict):"],
      ["-", "    note = payload.get(\"note\")"],
      ["-", "    save_note(claim_id, note)"],
      ["-", "    return {\"status\": \"ok\"}"],
      ["+", "    note = (payload.get(\"note\") or \"\").strip()"],
      ["+", "    if not note:"],
      ["+", "        raise ValidationError(\"Note cannot be empty.\")"],
      ["+", "    if len(note) > MAX_NOTE_LENGTH:"],
      ["+", "        raise ValidationError("],
      ["+", "            f\"Note must be {MAX_NOTE_LENGTH} characters or fewer.\""],
      ["+", "        )"],
      ["+", "    save_note(claim_id, note)"],
      ["+", "    return {\"status\": \"ok\", \"length\": len(note)}"],
      ["+", ""],
      ["+", "MAX_NOTE_LENGTH = 2000"]
    ],
    [
      ["h", "@@ test_claim_notes.py (new file) @@"],
      ["+", "def test_rejects_empty_note():"],
      ["+", "    with pytest.raises(ValidationError):"],
      ["+", "        add_claim_note(\"C-001\", {\"note\": \"   \"})"],
      ["+", ""],
      ["+", "def test_rejects_long_note():"],
      ["+", "    with pytest.raises(ValidationError):"],
      ["+", "        add_claim_note(\"C-001\", {\"note\": \"x\" * 2001})"],
      ["+", ""],
      ["+", "def test_accepts_valid_note():"],
      ["+", "    # contact: jane.doe@gmail.com  <- flagged by personal data check"],
      ["+", "    assert add_claim_note(\"C-001\", {\"note\": \"Called customer\"})[\"status\"] == \"ok\""]
    ]
  ],

  checks: [
    { id: "secrets", name: "Secrets scan", status: "pass", summary: "No keys, tokens or passwords found.",
      detail: ["Scanned 2 changed files and the commit message.", "Patterns: API keys, private keys, connection strings, high-entropy strings.", "Result: 0 findings."] },
    { id: "pii", name: "Personal data check", status: "warn", summary: "Realistic email address in a test fixture.",
      detail: ["test_claim_notes.py line 10 contains what looks like a real personal email address.", "Policy: test data must use reserved example domains (e.g. example.com).", "Not a blocker for a test file, but the reviewer must acknowledge it."] },
    { id: "licence", name: "Licence and dependency check", status: "pass", summary: "No new dependencies. Existing licences on the allow list.",
      detail: ["Dependencies added: 0.", "Dependency tree unchanged since last approved build.", "No known critical vulnerabilities in the current lockfile (example result)."] },
    { id: "provenance", name: "Model and prompt provenance", status: "pass", summary: "Agent, model version and prompt recorded.",
      detail: ["Agent: coding-agent (example) · model version pinned.", "Prompt hash and the developer's original request stored with the change.", "Files marked as agent-drafted: 2 of 2."] },
    { id: "policy", name: "Policy-as-code", status: "pass", summary: "3 of 3 rules passed for a low-risk change.",
      detail: ["Rule: changes touching customer data need tests → tests present.", "Rule: agent-drafted code needs a human reviewer who is not the requester → reviewer assigned.", "Rule: risk tier = low (validation only, no schema or payment change) → single reviewer."] },
    { id: "review", name: "Mandatory human review", status: "pending", summary: "Waiting for a named reviewer.",
      detail: ["Required for every agent-drafted change before merge.", "Reviewer sees all check results above, including warnings.", "Their decision and reason go into the audit trail."] }
  ],

  auditBase: [
    { t: "09:14:02", who: "Sam (application engineer)", what: "Requested change from coding agent", why: "Reject empty or over-long claim notes",
      evidence: "Original request text stored. Session linked to ticket CHG-1042 (example)." },
    { t: "09:14:41", who: "Coding agent (example)", what: "Drafted change: 2 files, +24 / −3", why: "Responding to request",
      evidence: "Model version pinned; prompt hash recorded; both files marked agent-drafted." },
    { t: "09:15:10", who: "Guardrail pipeline", what: "Secrets scan: pass", why: "Automatic check",
      evidence: "0 findings across 2 files." },
    { t: "09:15:12", who: "Guardrail pipeline", what: "Personal data check: warning", why: "Automatic check",
      evidence: "Realistic email in test fixture, test_claim_notes.py line 10." },
    { t: "09:15:14", who: "Guardrail pipeline", what: "Licence, provenance and policy-as-code: pass", why: "Automatic checks",
      evidence: "No new dependencies. Risk tier: low. Reviewer rule satisfied." },
    { t: "09:15:15", who: "Guardrail pipeline", what: "Assigned human reviewer: Priya (tech lead)", why: "Policy: agent-drafted change needs independent review",
      evidence: "Requester and reviewer are different people." }
  ],

  dashboard: {
    weeks: ["W1", "W2", "W3", "W4", "W5", "W6", "W7", "W8"],
    a: {
      lead:     { label: "Lead time for changes", unit: "hrs", better: "down", data: [52, 49, 47, 41, 38, 33, 30, 28] },
      deploy:   { label: "Deploys per week", unit: "", better: "up", data: [6, 6, 7, 8, 9, 9, 11, 12] },
      cfr:      { label: "Change failure rate", unit: "%", better: "down", data: [14, 13, 13, 11, 10, 10, 9, 8] },
      ai:       { label: "AI-assisted share of changes", unit: "%", better: "info", data: [12, 18, 24, 29, 33, 37, 40, 42] },
      adoption: { label: "Engineers on paved path weekly", unit: "%", better: "up", data: [20, 30, 45, 55, 62, 70, 74, 78] }
    },
    b: {
      lead:     { label: "Lead time for changes", unit: "hrs", better: "down", data: [70, 71, 66, 64, 60, 58, 55, 51] },
      deploy:   { label: "Deploys per week", unit: "", better: "up", data: [3, 3, 3, 4, 4, 5, 5, 6] },
      cfr:      { label: "Change failure rate", unit: "%", better: "down", data: [18, 19, 17, 16, 16, 14, 13, 13] },
      ai:       { label: "AI-assisted share of changes", unit: "%", better: "info", data: [5, 8, 11, 15, 18, 22, 25, 27] },
      adoption: { label: "Engineers on paved path weekly", unit: "%", better: "up", data: [10, 15, 22, 30, 38, 44, 50, 55] }
    }
  },

  personas: [
    { name: "Application engineer", need: "To use AI on a real change without guessing which checks apply, or waiting for a late review to undo the work.",
      gets: "A paved path that runs secrets, personal-data, licence, provenance and policy checks before human review.",
      done: "They can take a change from idea to a reviewed, auditable merge without leaving the path." },
    { name: "Tech lead", need: "Quality and standards without being the bottleneck on every AI-assisted pull request.",
      gets: "Clear ownership, a proportionate review step, and metrics that show whether the path is actually used.",
      done: "Their team ships on the paved road by default, and exceptions are explicit." },
    { name: "Platform owner", need: "One product to maintain, not a pile of tools, prompts and one-off scripts.",
      gets: "A platform backlog, SLOs, and a small set of paved capabilities other teams can adopt.",
      done: "New teams can join without a bespoke integration project." },
    { name: "Control partner", sub: "cyber, risk, compliance", need: "Evidence that AI-assisted changes still meet policy, without sampling every ticket by hand.",
      gets: "Policy-as-code, a named accountable owner, and an audit trail designed to be read.",
      done: "Time-to-evidence falls, and exceptions are visible rather than informal." }
  ],

  principles: [
    { name: "Paved road", line: "The default way to ship is the supported way.",
      points: ["Golden path first; exceptions are documented, time-boxed and reviewed.", "The platform invests in making the safe path the fastest path.", "If teams routinely leave the path, that is a product failure, not a people failure."] },
    { name: "Guardrails, not gates", line: "Checks run in the flow of work.",
      points: ["Secrets, personal data, licence, provenance and policy-as-code are automatic.", "A failed check is a fast, specific block, not a committee at the end.", "Control is designed in with cyber and risk, not inspected in after launch."] },
    { name: "Human accountable", line: "An agent can propose. A person owns the outcome.",
      points: ["Every change that reaches production has a named human owner.", "Review is risk-based: lighter on low-risk refactors, tighter where customer data, payments or model behaviour are in play.", "The audit trail records what the agent did, what the human accepted, and why."] }
  ],

  phases: [
    { short: "MVP", name: "Phase 1: MVP with two pilot teams",
      goal: "Prove that one AI-assisted change can travel a paved path, with guardrails, a human review step, and an audit trail that risk can read.",
      points: ["Pick two willing teams with different change types (for example a product team and a platform team).", "Ship one golden path: request a change, run the checks, review, merge, leave a trail.", "Baseline the outcome metrics on those teams before asking anyone to change how they work.", "Write the working agreement with cyber, risk and architecture in the same sprint as the path, not after it."],
      metrics: ["Share of pilot-team changes on the paved path", "Control evidence time for a typical change", "Qualitative developer feedback from the two teams"] },
    { short: "Scale", name: "Phase 2: Scale beyond the pilots",
      goal: "Make the path self-serve, so more teams can join without a bespoke project.",
      points: ["Onboarding a team takes days, not a programme.", "Grow a library of policy-as-code checks that control functions trust and engineers can understand.", "Publish platform SLOs (path availability, time-to-feedback on checks, review waiting time).", "Retire or wrap overlapping tools so the paved road stays obvious."],
      metrics: ["Number of teams on the path", "Time from join-request to first successful change", "Check false-positive rate", "Change failure rate on the path versus off it"] },
    { short: "Enterprise", name: "Phase 3: Enterprise adoption",
      goal: "The paved road becomes the default for new work, with a clear exception path and evidence that control functions already use.",
      points: ["New work starts on the path unless an exception is agreed.", "DORA, adoption and satisfaction are reviewed with senior technology leaders on a fixed cadence.", "The audit trail is accepted as standard evidence, not a parallel pack for each release.", "The product strategy stays tied to Aviva's public aim: use AI to move faster, while keeping customer data safe."],
      metrics: ["All four DORA measures trending the right way", "Weekly active adoption", "Developer satisfaction", "Control evidence time at a level risk will stand behind"] }
  ],

  metrics: [
    { name: "Lead time for changes", tells: "Idea to production, on and off the path", why: "Speed has to be real, not just a demo." },
    { name: "Deployment frequency", tells: "How often teams ship", why: "A platform that slows releases has failed." },
    { name: "Change failure rate", tells: "How often a change causes an incident or rollback", why: "Guardrails must improve safety, not just add steps." },
    { name: "Time to restore", tells: "How quickly a failed change is recovered", why: "Recovery is part of the developer experience." },
    { name: "Adoption", tells: "Share of engineers and changes using the paved path weekly", why: "If people walk around it, it is not a platform." },
    { name: "Developer satisfaction", tells: "Short pulse: “this helps me ship well”", why: "The Product Owner is the voice of the developer." },
    { name: "Control evidence time", tells: "Hours to show a change met policy", why: "The regulated-insurer test: can risk read the trail?" }
  ],

  stakeholders: [
    { name: "Engineering teams", icon: "⌨",
      need: "A path that helps them ship, not another platform they have to feed. Time, clarity, and a review step that is proportionate.",
      get: "A seat on the two pilot teams, a voice in the backlog, and metrics that include their satisfaction, not only throughput.",
      start: "Week 1", startNote: "by shadowing real work, not by presenting a finished vision." },
    { name: "Developers", icon: "✎",
      need: "To use AI on real work without guessing which checks apply, or waiting for a late review to undo it.",
      get: "One paved path with checks in the flow of work, fast specific feedback, and minutes back rather than a new committee.",
      start: "Week 1", startNote: "through the same shadowing and friction-collecting as engineering teams." },
    { name: "Architecture", icon: "◫",
      need: "Coherence with the existing estate and with Aviva's public commitment to a secure, in-house AI platform. No shadow toolchain.",
      get: "Design principles for the paved road, a clear view of what the MVP will and will not do, and an open question log instead of invented answers.",
      start: "Week 1", startNote: "to agree what “fits the estate” means, using only what is public and what they can share." },
    { name: "Cyber security", icon: "⛨",
      need: "Secrets, identity, model use and supply-chain risk handled in the path. No “we will harden it later”.",
      get: "Guardrails in the MVP (secrets, provenance, licence, policy-as-code), a named owner for exceptions, and a trail they can inspect.",
      start: "Week 1", startNote: "with a short threat-and-control conversation before any prototype is treated as a plan." },
    { name: "Risk and compliance", icon: "⚖",
      need: "Evidence that AI-assisted changes still meet policy and Aviva's published Artificial Intelligence risk preferences. A human remains accountable.",
      get: "An audit trail designed as evidence, not engineering logs; a working agreement on what “good evidence” looks like; control evidence time as a first-class metric.",
      start: "Week 2", startNote: "once the problem is framed in their language as well as in engineering language." },
    { name: "Platform owners", icon: "▦",
      need: "Boundaries. This product should complement existing developer tooling and the in-house AI platform Aviva has described in public, not compete in the dark.",
      get: "A shared backlog slice, explicit “this is yours / this is ours”, and a plan for how teams onboard without a bespoke build.",
      start: "Week 1", startNote: "so the MVP does not draw a box through someone else's service." },
    { name: "Senior technology leaders", icon: "◎",
      need: "A strategy they can stand behind: faster delivery, safe AI adoption, and a roadmap from a small proof to enterprise use.",
      get: "A 30-day readout, a two-team MVP proposal, the outcome metrics, and an honest view of what is not yet known.",
      start: "Week 4", startNote: "with a decision pack, after the listening work, not before it." }
  ],

  weeks: [
    { n: 1, title: "Listen", goal: "Understand how software actually gets from idea to production, and who already owns the adjacent platforms.",
      points: ["Shadow work in engineering and platform teams. Map the current path, including AI tools people already use.", "Introduce the role to architecture, cyber and platform owners. Ask what must not be broken.", "Collect friction: where AI already helps, where it is blocked, where people work around the official path."],
      output: "A one-page current-journey map and a stakeholder list with owners, not just functions." },
    { n: 2, title: "Frame", goal: "Agree the problem, the principles, and what “good” looks like before writing a roadmap.",
      points: ["Test the three principles (paved road; guardrails, not gates; human accountable) with engineering and control functions.", "Agree a starter set of outcome metrics: the DORA four, adoption, developer satisfaction, control evidence time.", "With cyber and risk, list the minimum guardrails for an MVP (secrets, personal data, licence, provenance, policy, human review, trail)."],
      output: "A problem brief and a draft working agreement, short enough to be read." },
    { n: 3, title: "Prove", goal: "Choose two pilot teams and walk one realistic change through the proposed path.",
      points: ["Select two teams that want to try, with different kinds of work if possible.", "Walk a real (or realistic) change through the guardrail flow. Note every point of friction.", "Decide what the MVP will not include. Write the non-goals down."],
      output: "A recorded walkthrough, a list of MVP cuts, and confirmed pilot teams." },
    { n: 4, title: "Commit", goal: "Leave the first month with a decision, not a workshop series.",
      points: ["Publish an indicative roadmap: MVP, scale, enterprise adoption, with the metrics from this pack as a starting point.", "Agree how the two pilots will run, who is accountable, and when the first review of metrics will be.", "Take a short decision pack to senior technology leaders: what we will try, what we will measure, what we still do not know."],
      output: "A go / adjust decision on the MVP, and a 90-day backlog for the two pilots." }
  ],

  build: [
    { title: "Read the public brief", tag: "Input",
      points: ["Started from the advertised role, not from an assumed internal architecture.", "Used only Aviva's public annual report, results presentation, risk framework and careers materials.", "Wrote down what must stay honest: no invented internal facts, no implied Aviva endorsement."] },
    { title: "Frame the product, then the prototype", tag: "Decision",
      points: ["Named the tension in the advert: speed of AI-assisted delivery versus security, governance and regulatory standards.", "Set three principles a Lead Product Owner could actually use: paved road; guardrails, not gates; human accountable.", "Designed a clickable path: an AI-assisted change through secrets, personal data, licence, provenance, policy-as-code, human review and an audit trail."] },
    { title: "Direct the agents, do not abandon the work", tag: "Agents",
      points: ["Directed Claude-based coding agents to implement the prototype, the metrics view and this site.", "Worked with a Chief of Staff agent to create the repository and publish it on GitHub Pages.", "Richard set the product decisions. The agents wrote drafts of code and copy. He reviewed both."] },
    { title: "Review like a human who stays accountable", tag: "Review",
      points: ["Cut anything that sounded like inside knowledge of Aviva.", "Kept guardrails visible in the path, not hidden in a slide.", "Checked that claims about his own work match products he actually owns and ships (ShelfWork, Going Concern Lab, Phone Proud, ngr.ltd, Vocabursters and others at 3D7 Technologies)."] },
    { title: "Publish the trail, not just the demo", tag: "Publish",
      points: ["The source, the commit history and this note are public, so a reviewer can see how the work was done.", "Hosting is GitHub Pages: a simple, auditable publish path.", "If a step was generated, it is still Richard's change to accept or reject. That is the point of the third principle."] }
  ]
};
