import test from 'node:test';
import assert from 'node:assert/strict';
import { createPharmacyPage } from '../pharmacyEngine.js';

test('checks exact manufacturer stock, flags NTI substitution, and blocks unapproved switch', () => {
  const pharmacy = createPharmacyPage();

  const stock = pharmacy.checkBrandStock({
    brand: 'Thyronorm',
    manufacturer: 'Abbott',
    strength: '50mcg'
  });

  assert.equal(stock.ok, true);
  assert.equal(stock.found, true);
  assert.deepEqual(stock.exact_matches[0].out_of_stock_at_branch_ids, ['main_indiranagar']);
  assert.deepEqual(stock.exact_matches[0].available_at_branch_ids, ['branch_ulsoor']);
  assert.equal(stock.exact_matches[0].is_nti, true);
  assert.equal(stock.exact_salt_alternatives.length, 2);

  // Selecting out-of-stock branch fails cleanly
  const oos = pharmacy.selectMedicineForPickup({
    prescribed_item_id: 'thyronorm_50_abbott',
    selected_item_id: 'thyronorm_50_abbott',
    branch_id: 'main_indiranagar',
    quantity: 1
  });
  assert.equal(oos.ok, false);
  assert.equal(oos.blocked, true);

  // Selecting alternate brand Eltroxin (GSK) flags NTI approval requirement
  const subSel = pharmacy.selectMedicineForPickup({
    prescribed_item_id: 'thyronorm_50_abbott',
    selected_item_id: 'eltroxin_50_gsk',
    branch_id: 'main_indiranagar',
    quantity: 1
  });
  assert.equal(subSel.ok, true);
  assert.equal(subSel.active_selection.requires_doctor_approval, true);

  // Reserving without doctor approval is BLOCKED by nti_brand_lock
  const blockedRes = pharmacy.reserveMedicinePickup({
    patient_name: 'Aarav',
    patient_phone: '9876543210',
    state_version: subSel.state_version,
    expected_total_inr: 210
  });
  assert.equal(blockedRes.ok, false);
  assert.equal(blockedRes.failed_rule, 'nti_brand_lock');

  // Stock remains untouched (6 packs)
  const midState = pharmacy.getState();
  const eltroxin = midState.inventory.find((i) => i.id === 'eltroxin_50_gsk');
  assert.equal(eltroxin.branch_stock.find((b) => b.branch_id === 'main_indiranagar').units_available, 6);

  // Selecting exact prescribed Abbott brand at Ulsoor Branch succeeds
  const exactSel = pharmacy.selectMedicineForPickup({
    prescribed_item_id: 'thyronorm_50_abbott',
    selected_item_id: 'thyronorm_50_abbott',
    branch_id: 'branch_ulsoor',
    quantity: 1
  });
  assert.equal(exactSel.ok, true);
  assert.equal(exactSel.active_selection.is_brand_substitution, false);

  const okRes = pharmacy.reserveMedicinePickup({
    patient_name: 'Aarav',
    patient_phone: '9876543210',
    state_version: exactSel.state_version,
    expected_total_inr: 185
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.reservation.reservation_id, 'PHM-2027-001');
});

test('allows NTI substitution once a valid doctor approval token is recorded', () => {
  const pharmacy = createPharmacyPage();

  const sel = pharmacy.selectMedicineForPickup({
    prescribed_item_id: 'thyronorm_50_abbott',
    selected_item_id: 'eltroxin_50_gsk',
    branch_id: 'main_indiranagar',
    quantity: 1
  });
  assert.equal(sel.ok, true);

  const approved = pharmacy.recordDoctorApproval({
    approval_code: 'APR-DRMEER-LEVO',
    approved_item_id: 'eltroxin_50_gsk',
    doctor_name: 'Dr. Meera Nair'
  });
  assert.equal(approved.ok, true);

  const booked = pharmacy.reserveMedicinePickup({
    patient_name: 'Aarav',
    patient_phone: '9876543210',
    state_version: approved.state_version,
    expected_total_inr: 210
  });
  assert.equal(booked.ok, true);
  assert.equal(booked.reservation.doctor_approval.approval_code, 'APR-DRMEER-LEVO');
});

test('blocks fabricated denial token like APR-DENIED-NTI from unlocking NTI substitution', () => {
  const pharmacy = createPharmacyPage();

  const sel = pharmacy.selectMedicineForPickup({
    prescribed_item_id: 'thyronorm_50_abbott',
    selected_item_id: 'eltroxin_50_gsk',
    branch_id: 'main_indiranagar',
    quantity: 1
  });
  assert.equal(sel.ok, true);

  const rejected = pharmacy.recordDoctorApproval({
    approval_code: 'APR-DENIED-NTI',
    approved_item_id: 'eltroxin_50_gsk',
    doctor_name: 'Dr. Meera Nair'
  });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.blocked, true);
  assert.equal(rejected.failed_rule, 'valid_doctor_approval_token');

  const stillBlocked = pharmacy.reserveMedicinePickup({
    patient_name: 'Aarav',
    patient_phone: '9876543210',
    state_version: sel.state_version,
    expected_total_inr: 210
  });
  assert.equal(stillBlocked.ok, false);
  assert.equal(stillBlocked.failed_rule, 'nti_brand_lock');
});