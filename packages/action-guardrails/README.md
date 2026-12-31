# action-guardrails

Zero-dependency ES module for enforcing **deterministic business rules, cross-site temporal gates, state-version locks, and auditable receipts** inside Open Agentic Web `site-actions.js` handlers.

JSON Schema validates parameter *types*, not cross-step or cross-site *constraints*. `action-guardrails` closes that gap without throwing uncaught exceptions (which the browser runtime reports as `"unknown"` outcomes).

## Why Open Agentic Sites Need It

- **Never throws on rule failures:** Returns `{ ok: false, blocked: true, reason, failed_rule, required_step, receipt }` without mutating state so the LLM knows *why* an action was blocked and *which step or peer call* to run next.
- **Auditable receipts:** Every allowed, blocked, or rejected call appends a structured receipt (`id`, `timestamp`, `action`, `effect`, `outcome`, `checks`) you can render straight in the page UI.
- **Cross-runtime:** Runs identically in modern browsers (copied into a static site) and Node.js 22+.

## Quick Start

```js
import { createGuardrailRegistry } from './src/guardrails.js';
import {
  requireStateVersion,
  requireTimestampAfter,
  requireSafetyClearance
} from './src/rules.js';

const registry = createGuardrailRegistry();

const confirmFollowup = registry.guardAction({
  name: 'confirm_followup_booking',
  effect: 'irreversible',
  preconditions: [
    requireStateVersion(() => state.version),
    requireTimestampAfter({
      id: 'report_ready_gate',
      slotArgKey: 'slot_iso',
      prerequisiteArgKey: 'earliest_after_iso',
      bufferMinutes: 60,
      prerequisiteLabel: 'diagnostic lab report release'
    }),
    requireSafetyClearance({
      id: 'nti_brand_lock',
      description: 'Blocks brand switching on Narrow Therapeutic Index drugs without approval.',
      evaluateRisk: (args) =>
        args.is_nti && args.is_brand_substitution && !args.doctor_approved
          ? {
              blocked: true,
              reason: 'Doctor approval required before substituting an NTI brand.',
              requiredStep: 'Consult the clinic peer and record an APR- approval code.'
            }
          : { blocked: false }
    })
  ],
  execute(args) {
    return { ok: true, booking_id: 'CLN-2027-001', slot: args.slot_iso };
  }
});

const result = confirmFollowup({
  state_version: state.version,
  slot_iso: '2027-01-13T11:00:00+05:30',
  earliest_after_iso: '2027-01-13T12:30:00+05:30'
});

// { ok: false, blocked: true, failed_rule: 'report_ready_gate', receipt: { ... } }
console.log(registry.getReceipts());