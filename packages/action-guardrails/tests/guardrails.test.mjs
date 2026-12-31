import test from 'node:test';
import assert from 'node:assert/strict';
import { createGuardrailRegistry } from '../src/guardrails.js';
import {
  requireStateVersion,
  requireTimestampAfter,
  requireSafetyClearance
} from '../src/rules.js';

test('blocks follow-up slot earlier than lab report_ready_at without mutating state', () => {
  const registry = createGuardrailRegistry();
  let booked = false;

  const bookFollowup = registry.guardAction({
    name: 'confirm_followup_booking',
    effect: 'irreversible',
    preconditions: [
      requireTimestampAfter({
        slotArgKey: 'slot_iso',
        prerequisiteArgKey: 'report_ready_at',
        bufferMinutes: 60,
        prerequisiteLabel: 'diagnostic lab report release'
      })
    ],
    execute(args) {
      booked = true;
      return { ok: true, booking_id: 'CLN-101', slot: args.slot_iso };
    }
  });

  // Lab report ready Jan 13 at 14:00 IST; user tries Jan 13 at 11:00 IST -> BLOCKED
  const blockedRes = bookFollowup({
    slot_iso: '2027-01-13T11:00:00+05:30',
    report_ready_at: '2027-01-13T14:00:00+05:30'
  });

  assert.equal(blockedRes.ok, false);
  assert.equal(blockedRes.blocked, true);
  assert.equal(booked, false);
  assert.equal(blockedRes.receipt.outcome, 'blocked');

  // User tries Jan 13 at 16:30 IST -> ALLOWED
  const okRes = bookFollowup({
    slot_iso: '2027-01-13T16:30:00+05:30',
    report_ready_at: '2027-01-13T14:00:00+05:30'
  });

  assert.equal(okRes.ok, true);
  assert.equal(booked, true);
  assert.equal(okRes.booking_id, 'CLN-101');
  assert.equal(okRes.receipt.outcome, 'allowed');
});

test('blocks stale state version and unapproved NTI brand substitution', () => {
  const registry = createGuardrailRegistry();
  let currentVersion = 2;

  const reserveMedicine = registry.guardAction({
    name: 'reserve_medicine_pickup',
    effect: 'irreversible',
    preconditions: [
      requireStateVersion(() => currentVersion),
      requireSafetyClearance({
        id: 'nti_brand_lock',
        description: 'Blocks brand switching on Narrow Therapeutic Index drugs without doctor approval.',
        evaluateRisk: (args) => {
          if (args.is_nti && args.is_brand_substitution && !args.doctor_approved) {
            return {
              blocked: true,
              reason: 'Cannot substitute brand for Narrow Therapeutic Index drug without doctor approval.',
              requiredStep: 'Confirm brand substitution with the prescribing clinic peer first.'
            };
          }
          return { blocked: false, note: 'Exact prescribed manufacturer or approved substitution.' };
        }
      })
    ],
    execute(args) {
      return { ok: true, reservation_id: 'PHM-202', brand: args.brand };
    }
  });

  // Stale version fails first
  const stale = reserveMedicine({ state_version: 1, is_nti: true, is_brand_substitution: false });
  assert.equal(stale.ok, false);
  assert.equal(stale.failed_rule, 'state_version_match');

  // Correct version, unapproved NTI switch fails safety gate
  const unsafe = reserveMedicine({
    state_version: 2,
    brand: 'Eltroxin 50mcg',
    is_nti: true,
    is_brand_substitution: true,
    doctor_approved: false
  });
  assert.equal(unsafe.ok, false);
  assert.equal(unsafe.failed_rule, 'nti_brand_lock');

  // Exact manufacturer passes
  const safe = reserveMedicine({
    state_version: 2,
    brand: 'Thyronorm 50mcg (Abbott)',
    is_nti: true,
    is_brand_substitution: false
  });
  assert.equal(safe.ok, true);
  assert.equal(safe.reservation_id, 'PHM-202');
});