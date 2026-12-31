import test from 'node:test';
import assert from 'node:assert/strict';
import { createLabPage } from '../prepEngine.js';

test('detects fasting + full bladder conflict, thyroid med hold, and blocks afternoon slot', () => {
  const lab = createLabPage();

  const sel = lab.setSelectedTests({
    test_ids: ['lipid_panel', 'thyroid_tsh', 'usg_abdomen']
  });
  assert.equal(sel.ok, true);

  const meds = lab.setMedications({ medications: ['Thyronorm 50mcg (Abbott)'] });
  assert.equal(meds.ok, true);

  const plan = meds.prep_plan;
  assert.equal(plan.requires_fasting, true);
  assert.equal(plan.fasting_window, '10–12 hours');
  assert.equal(plan.requires_full_bladder, true);
  assert.equal(plan.prep_conflicts.length, 1);
  assert.equal(plan.prep_conflicts[0].id, 'fasting_plus_full_bladder');
  assert.equal(plan.medication_warnings.length, 1);
  assert.equal(plan.medication_warnings[0].rule_id, 'levothyroxine_tsh_timing');
  assert.equal(plan.max_tat_hours, 28);

  // Afternoon slot MUST be blocked deterministically
  const badSlot = lab.selectSlot({ slot_id: 'slot_jan12_1530' });
  assert.equal(badSlot.ok, false);
  assert.equal(badSlot.blocked, true);
  assert.equal(badSlot.failed_rule, 'slot_prep_compatibility');

  // Morning slot succeeds and computes report_ready_at (Jan 12 08:30 + 28h = Jan 13 12:30 IST)
  const goodSlot = lab.selectSlot({ slot_id: 'slot_jan12_0830' });
  assert.equal(goodSlot.ok, true);
  assert.equal(goodSlot.prep_plan.report_ready_at, '2027-01-13T12:30:00+05:30');
  assert.equal(goodSlot.prep_plan.handoff_for_clinic.earliest_followup_after_iso, '2027-01-13T12:30:00+05:30');

  // Booking with wrong state_version or wrong fee fails cleanly
  const stale = lab.confirmBooking({
    patient_name: 'Aarav',
    patient_phone: '9876543210',
    state_version: 1,
    expected_total_inr: 2600
  });
  assert.equal(stale.ok, false);
  assert.equal(stale.failed_rule, 'state_version_match');

  // Booking with current state_version and exact total succeeds
  const booked = lab.confirmBooking({
    patient_name: 'Aarav',
    patient_phone: '9876543210',
    state_version: goodSlot.state_version,
    expected_total_inr: 2600
  });
  assert.equal(booked.ok, true);
  assert.equal(booked.booking.booking_id, 'LAB-2027-001');
  assert.equal(booked.receipt.outcome, 'allowed');
});