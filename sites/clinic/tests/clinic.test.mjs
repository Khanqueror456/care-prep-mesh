import test from 'node:test';
import assert from 'node:assert/strict';
import { createClinicPage } from '../clinicEngine.js';

test('blocks follow-up slots before lab report release + 60m buffer and allows valid slot', () => {
  const clinic = createClinicPage();
  const reportReady = '2027-01-13T12:30:00+05:30';

  // Selecting before report_ready_at is supplied is blocked
  const noGate = clinic.selectSlot({ slot_id: 'cln_jan13_1630' });
  assert.equal(noGate.ok, false);
  assert.equal(noGate.failed_rule, 'report_ready_gate');

  const query = clinic.getFollowupSlotsAfter({
    earliest_after_iso: reportReady,
    doctor_id: 'dr_meera_nair'
  });
  assert.equal(query.ok, true);
  assert.deepEqual(
    query.eligible_slots.map((s) => s.id),
    ['cln_jan13_1630', 'cln_jan14_1100']
  );
  // Jan 13 13:00 is only 30 min after 12:30 -> must be blocked by 60m buffer
  assert.ok(query.blocked_slots.some((s) => s.id === 'cln_jan13_1300'));

  const tooClose = clinic.selectSlot({
    slot_id: 'cln_jan13_1300',
    earliest_after_iso: reportReady
  });
  assert.equal(tooClose.ok, false);
  assert.equal(tooClose.failed_rule, 'report_ready_gate');

  const validSlot = clinic.selectSlot({
    slot_id: 'cln_jan13_1630',
    earliest_after_iso: reportReady
  });
  assert.equal(validSlot.ok, true);

  const booked = clinic.confirmBooking({
    patient_name: 'Aarav',
    patient_phone: '9876543210',
    state_version: validSlot.state_version,
    expected_fee_inr: 700
  });
  assert.equal(booked.ok, true);
  assert.equal(booked.booking.booking_id, 'CLN-2027-001');
});

test('enforces doctor brand-substitution policies deterministically', () => {
  const clinic = createClinicPage();

  const levoDenied = clinic.checkDoctorBrandApproval({
    doctor_id: 'dr_meera_nair',
    active_salt: 'Levothyroxine Sodium',
    prescribed_brand: 'Thyronorm 50mcg',
    proposed_brand: 'Eltroxin 50mcg',
    proposed_manufacturer: 'GSK'
  });
  assert.equal(levoDenied.ok, true);
  assert.equal(levoDenied.approved, false);
  assert.equal(levoDenied.approval_code, null);

  const metApproved = clinic.checkDoctorBrandApproval({
    doctor_id: 'dr_rohan_kulkarni',
    active_salt: 'Metformin Hydrochloride',
    prescribed_brand: 'Glycomet 500mg',
    proposed_brand: 'Glucophage 500mg',
    proposed_manufacturer: 'Merck'
  });
  assert.equal(metApproved.ok, true);
  assert.equal(metApproved.approved, true);
  assert.match(metApproved.approval_code, /^APR-/);
});