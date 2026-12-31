/**
 * Built-in reusable guardrail rules for Open Agentic Web sites.
 */

/**
 * Prevents stale irreversible commits when page state changed since the user reviewed it.
 */
export function requireStateVersion(getCurrentVersion, versionArgKey = 'state_version') {
  return {
    id: 'state_version_match',
    description: 'Verifies page state has not changed since last read.',
    check(args) {
      const current = getCurrentVersion();
      const provided = args?.[versionArgKey];

      if (provided === undefined || provided === null) {
        return {
          passed: false,
          reason: `Missing "${versionArgKey}". Read the current page state before confirming.`,
          requiredStep: 'Call the site read action to obtain the latest state_version.'
        };
      }

      if (Number(provided) !== Number(current)) {
        return {
          passed: false,
          reason: `State version mismatch (expected ${current}, received ${provided}). Page state changed.`,
          requiredStep: 'Re-read the current state and confirm the updated details with the visitor.'
        };
      }

      return { passed: true, note: `Verified state_version=${current}` };
    }
  };
}

/**
 * Enforces cross-site temporal dependency: targetSlot must be at or after prerequisiteIso
 * (plus an optional buffer in minutes).
 */
export function requireTimestampAfter({
  id = 'prerequisite_timestamp_gate',
  slotArgKey = 'slot_iso',
  prerequisiteArgKey = 'earliest_after_iso',
  bufferMinutes = 0,
  prerequisiteLabel = 'prerequisite completion'
} = {}) {
  return {
    id,
    description: `Ensures ${slotArgKey} is scheduled after ${prerequisiteLabel}.`,
    check(args) {
      const slotRaw = args?.[slotArgKey];
      const prereqRaw = args?.[prerequisiteArgKey];

      if (!prereqRaw) {
        return {
          passed: false,
          reason: `Missing "${prerequisiteArgKey}" from ${prerequisiteLabel}.`,
          requiredStep: `Obtain the verified timestamp from ${prerequisiteLabel} first.`
        };
      }

      const slotMs = Date.parse(slotRaw);
      const prereqMs = Date.parse(prereqRaw);

      if (Number.isNaN(slotMs) || Number.isNaN(prereqMs)) {
        return {
          passed: false,
          reason: `Invalid ISO timestamp for "${slotArgKey}" or "${prerequisiteArgKey}".`,
          requiredStep: 'Pass valid ISO-8601 timestamps with timezone offsets.'
        };
      }

      const minAllowedMs = prereqMs + bufferMinutes * 60 * 1000;
      if (slotMs < minAllowedMs) {
        const minAllowedIso = new Date(minAllowedMs).toISOString();
        return {
          passed: false,
          reason: `Selected slot (${slotRaw}) is earlier than allowed (${minAllowedIso}) for ${prerequisiteLabel}.`,
          requiredStep: `Pick a slot at or after ${minAllowedIso}.`
        };
      }

      return {
        passed: true,
        note: `Slot ${slotRaw} satisfies >= ${prereqRaw} (+${bufferMinutes}m buffer)`
      };
    }
  };
}

/**
 * Hard safety gate that blocks an action when a deterministic risk predicate fires
 * unless an explicit override/approval flag is present.
 */
export function requireSafetyClearance({
  id,
  description,
  evaluateRisk,
  requiredStep
}) {
  return {
    id,
    description,
    check(args, context) {
      const risk = evaluateRisk(args, context);
      if (risk && risk.blocked) {
        return {
          passed: false,
          reason: risk.reason,
          requiredStep: risk.requiredStep || requiredStep || null
        };
      }
      return { passed: true, note: risk?.note || 'Safety check passed' };
    }
  };
}