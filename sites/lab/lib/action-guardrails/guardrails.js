/**
 * Deterministic Action Guardrails for Open Agentic Web Sites.
 * Zero-dependency ES module for browser site-actions.js and Node.js tests.
 *
 * Contract:
 * - Never throws on business-rule failures; always returns { ok: false, reason, ... }
 *   without mutating state, matching Open Agentic Web site-action conventions.
 * - Produces an auditable verification receipt for every guarded execution.
 */

export function createGuardrailRegistry() {
  const receipts = [];

  function recordReceipt(entry) {
    const receipt = {
      id: `rcpt_${receipts.length + 1}`,
      timestamp: new Date().toISOString(),
      ...entry
    };
    receipts.push(receipt);
    return receipt;
  }

  /**
   * Wrap any site operation with deterministic preconditions.
   *
   * @param {Object} config
   * @param {string} config.name - Action name (matches site-actions.js)
   * @param {'read'|'write'|'irreversible'} config.effect - Action effect level
   * @param {Array<{id: string, description: string, check: Function}>} [config.preconditions]
   * @param {Function} config.execute - Underlying deterministic site function (args, ctx) => result
   */
  function guardAction({ name, effect = 'read', preconditions = [], execute }) {
    if (!name || typeof execute !== 'function') {
      throw new Error('guardAction requires a non-empty name and an execute function.');
    }

    return function guardedOperation(args = {}, context = {}) {
      const checks = [];

      for (const rule of preconditions) {
        const verdict = rule.check(args, context);
        if (!verdict || verdict.passed !== true) {
          const reason = verdict?.reason || `Blocked by rule "${rule.id}".`;
          const requiredStep = verdict?.requiredStep || null;

          checks.push({
            ruleId: rule.id,
            description: rule.description,
            passed: false,
            reason
          });

          const receipt = recordReceipt({
            action: name,
            effect,
            outcome: 'blocked',
            failedRule: rule.id,
            reason,
            requiredStep,
            checks
          });

          return {
            ok: false,
            blocked: true,
            reason,
            failed_rule: rule.id,
            required_step: requiredStep,
            receipt
          };
        }

        checks.push({
          ruleId: rule.id,
          description: rule.description,
          passed: true,
          note: verdict.note || null
        });
      }

      const result = execute(args, context);

      if (!result || result.ok === false) {
        const reason = result?.reason || `Action "${name}" could not be completed.`;
        const receipt = recordReceipt({
          action: name,
          effect,
          outcome: 'rejected',
          reason,
          checks
        });
        return {
          ...result,
          ok: false,
          reason,
          receipt
        };
      }

      const receipt = recordReceipt({
        action: name,
        effect,
        outcome: 'allowed',
        checks
      });

      return {
        ...result,
        ok: true,
        receipt
      };
    };
  }

  return {
    guardAction,
    getReceipts: () => [...receipts],
    clearReceipts: () => {
      receipts.length = 0;
    }
  };
}