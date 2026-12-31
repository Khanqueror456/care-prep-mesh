import { LAB_INFO, DIAGNOSTIC_TESTS, MEDICATION_PREP_RULES, INITIAL_SLOTS } from './data.js';
import { createGuardrailRegistry } from './lib/action-guardrails/guardrails.js';
import { requireStateVersion, requireSafetyClearance } from './lib/action-guardrails/rules.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toIstIsoString(utcMs) {
  const istDate = new Date(utcMs + IST_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${istDate.getUTCFullYear()}-${pad(istDate.getUTCMonth() + 1)}-${pad(istDate.getUTCDate())}` +
    `T${pad(istDate.getUTCHours())}:${pad(istDate.getUTCMinutes())}:00+05:30`
  );
}

function formatIstReadable(isoString) {
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return isoString;
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(new Date(ms)) + ' IST';
}

export function createLabPage() {
  const registry = createGuardrailRegistry();

  const state = {
    state_version: 1,
    selected_test_ids: [],
    medications: [],
    selected_slot_id: null,
    slots: INITIAL_SLOTS.map((s) => ({ ...s })),
    bookings: []
  };

  function getTestById(id) {
    return DIAGNOSTIC_TESTS.find((t) => t.id === id) || null;
  }

  function getSlotById(id) {
    return state.slots.find((s) => s.id === id) || null;
  }

  function computePrepPlan({
    test_ids = state.selected_test_ids,
    medications = state.medications,
    slot_id = state.selected_slot_id
  } = {}) {
    const uniqueIds = [...new Set(test_ids)];
    const tests = uniqueIds.map(getTestById).filter(Boolean);

    if (tests.length === 0) {
      return {
        ok: true,
        has_tests: false,
        tests: [],
        requires_fasting: false,
        fasting_window: null,
        requires_morning_slot: false,
        requires_full_bladder: false,
        prep_conflicts: [],
        medication_warnings: [],
        max_tat_hours: 0,
        bottleneck_test: null,
        total_fee_inr: 0,
        compatible_slot_ids: state.slots.filter((s) => s.remaining_spots > 0).map((s) => s.id),
        report_ready_at: null,
        report_ready_label: null,
        handoff_for_clinic: null
      };
    }

    const requires_fasting = tests.some((t) => t.requires_fasting);
    const fasting_hours_min = Math.max(...tests.map((t) => t.fasting_hours_min));
    const fasting_hours_max = Math.max(...tests.map((t) => t.fasting_hours_max));
    const requires_morning_slot = tests.some((t) => t.morning_only);
    const requires_full_bladder = tests.some((t) => t.requires_full_bladder);
    const total_fee_inr = tests.reduce((sum, t) => sum + t.fee_inr, 0);

    const bottleneck = tests.reduce((slowest, t) => (t.tat_hours > slowest.tat_hours ? t : slowest), tests[0]);

    const prep_conflicts = [];
    if (requires_fasting && requires_full_bladder) {
      prep_conflicts.push({
        id: 'fasting_plus_full_bladder',
        severity: 'high',
        title: 'Fasting + Full Bladder Overlap',
        detail:
          `Maintain your ${fasting_hours_min}–${fasting_hours_max} hour overnight fast, then drink 750 ml of PLAIN WATER ONLY 45 minutes before your slot. Do NOT drink tea, coffee, milk, or juice—they will invalidate the fasting blood panel.`
      });
    }

    const normalizedMeds = medications
      .map((m) => String(m).trim())
      .filter(Boolean);

    const medication_warnings = [];
    for (const rule of MEDICATION_PREP_RULES) {
      const matchedMeds = normalizedMeds.filter((med) =>
        rule.keywords.some((kw) => med.toLowerCase().includes(kw))
      );
      const affectedSelected = tests
        .filter((t) => rule.affects_tests.includes(t.id))
        .map((t) => t.name);

      if (matchedMeds.length > 0 && affectedSelected.length > 0) {
        medication_warnings.push({
          rule_id: rule.id,
          severity: rule.severity,
          matched_medications: matchedMeds,
          affected_tests: affectedSelected,
          title: rule.title,
          guidance: rule.guidance
        });
      }
    }

    const compatible_slot_ids = state.slots
      .filter((s) => s.remaining_spots > 0 && (!requires_morning_slot || s.is_morning_fasting_window))
      .map((s) => s.id);

    let report_ready_at = null;
    let report_ready_label = null;
    let handoff_for_clinic = null;

    if (slot_id) {
      const slot = getSlotById(slot_id);
      if (slot) {
        const readyMs = Date.parse(slot.start_iso) + bottleneck.tat_hours * 60 * 60 * 1000;
        report_ready_at = toIstIsoString(readyMs);
        report_ready_label = formatIstReadable(report_ready_at);

        // Strictly minimized payload safe to share with the Clinic peer (zero PII, zero test names)
        handoff_for_clinic = {
          lab_slot_iso: slot.start_iso,
          earliest_followup_after_iso: report_ready_at,
          earliest_followup_label: report_ready_label
        };
      }
    }

    return {
      ok: true,
      has_tests: true,
      tests: tests.map((t) => ({ id: t.id, name: t.name, fee_inr: t.fee_inr, tat_hours: t.tat_hours })),
      requires_fasting,
      fasting_window: requires_fasting ? `${fasting_hours_min}–${fasting_hours_max} hours` : null,
      requires_morning_slot,
      requires_full_bladder,
      prep_conflicts,
      medication_warnings,
      max_tat_hours: bottleneck.tat_hours,
      bottleneck_test: bottleneck.name,
      total_fee_inr,
      compatible_slot_ids,
      report_ready_at,
      report_ready_label,
      handoff_for_clinic
    };
  }

  function getState() {
    const prep_plan = computePrepPlan();
    return {
      ok: true,
      lab: LAB_INFO,
      state_version: state.state_version,
      catalog: DIAGNOSTIC_TESTS,
      selected_test_ids: [...state.selected_test_ids],
      medications: [...state.medications],
      selected_slot_id: state.selected_slot_id,
      slots: state.slots.map((s) => ({
        ...s,
        compatible: prep_plan.compatible_slot_ids.includes(s.id)
      })),
      prep_plan,
      bookings: [...state.bookings],
      guardrail_receipts: registry.getReceipts()
    };
  }

  const setSelectedTests = registry.guardAction({
    name: 'set_selected_tests',
    effect: 'write',
    preconditions: [
      requireSafetyClearance({
        id: 'valid_test_ids',
        description: 'Ensures every requested test ID exists in the diagnostic catalog.',
        evaluateRisk: ({ test_ids }) => {
          if (!Array.isArray(test_ids)) {
            return { blocked: true, reason: 'test_ids must be an array of catalog test IDs.' };
          }
          const unknown = test_ids.filter((id) => !getTestById(id));
          if (unknown.length > 0) {
            return {
              blocked: true,
              reason: `Unknown test ID(s): ${unknown.join(', ')}.`,
              requiredStep: 'Call get_lab_state to view valid catalog test IDs.'
            };
          }
          return { blocked: false, note: `Validated ${test_ids.length} test ID(s).` };
        }
      })
    ],
    execute({ test_ids }) {
      state.selected_test_ids = [...new Set(test_ids)];
      state.state_version += 1;

      // Clear selected slot if the new test selection makes it incompatible
      let clearedSlotNotice = null;
      if (state.selected_slot_id) {
        const plan = computePrepPlan();
        if (!plan.compatible_slot_ids.includes(state.selected_slot_id)) {
          clearedSlotNotice = `Cleared previously selected slot (${state.selected_slot_id}) because the updated panel requires a morning fasting window.`;
          state.selected_slot_id = null;
        }
      }

      return {
        ok: true,
        state_version: state.state_version,
        selected_test_ids: [...state.selected_test_ids],
        cleared_slot_notice: clearedSlotNotice,
        prep_plan: computePrepPlan()
      };
    }
  });

  const setMedications = registry.guardAction({
    name: 'set_medications',
    effect: 'write',
    preconditions: [
      requireSafetyClearance({
        id: 'valid_medications_list',
        description: 'Validates local medication list format (stays strictly in browser).',
        evaluateRisk: ({ medications }) => {
          if (!Array.isArray(medications)) {
            return { blocked: true, reason: 'medications must be an array of strings.' };
          }
          return { blocked: false, note: `Stored ${medications.length} local medication entries.` };
        }
      })
    ],
    execute({ medications }) {
      state.medications = medications.map((m) => String(m).trim()).filter(Boolean);
      state.state_version += 1;
      return {
        ok: true,
        state_version: state.state_version,
        medications: [...state.medications],
        prep_plan: computePrepPlan()
      };
    }
  });

  const selectSlot = registry.guardAction({
    name: 'select_lab_slot',
    effect: 'write',
    preconditions: [
      requireSafetyClearance({
        id: 'slot_prep_compatibility',
        description: 'Blocks selecting afternoon/non-fasting slots when a morning fasting panel is selected.',
        evaluateRisk: ({ slot_id }) => {
          if (state.selected_test_ids.length === 0) {
            return {
              blocked: true,
              reason: 'Select at least one diagnostic test before choosing a slot.',
              requiredStep: 'Call set_selected_tests first.'
            };
          }
          const slot = getSlotById(slot_id);
          if (!slot) {
            return { blocked: true, reason: `Unknown slot_id "${slot_id}".` };
          }
          if (slot.remaining_spots <= 0) {
            return { blocked: true, reason: `Slot "${slot.label}" is full.` };
          }
          const plan = computePrepPlan();
          if (!plan.compatible_slot_ids.includes(slot_id)) {
            return {
              blocked: true,
              reason: `Slot "${slot.label}" is outside the morning fasting window required by your selected tests.`,
              requiredStep: `Choose one of the compatible morning slots: ${plan.compatible_slot_ids.join(', ')}.`
            };
          }
          return { blocked: false, note: `Slot ${slot.label} is compatible with selected tests.` };
        }
      })
    ],
    execute({ slot_id }) {
      state.selected_slot_id = slot_id;
      state.state_version += 1;
      const plan = computePrepPlan();
      return {
        ok: true,
        state_version: state.state_version,
        selected_slot_id: state.selected_slot_id,
        prep_plan: plan
      };
    }
  });

  // Read-only pre-check used both by the UI confirmation dialog and confirmBooking
  function validateBooking({ patient_name, patient_phone, state_version, expected_total_inr } = {}) {
    if (state.selected_test_ids.length === 0) {
      return { ok: false, reason: 'No diagnostic tests selected. Choose at least one test first.' };
    }
    if (!state.selected_slot_id) {
      return { ok: false, reason: 'No collection slot selected. Pick a compatible slot first.' };
    }
    const slot = getSlotById(state.selected_slot_id);
    if (!slot || slot.remaining_spots <= 0) {
      return { ok: false, reason: 'Selected slot is no longer available.' };
    }
    if (!patient_name || String(patient_name).trim().length < 2) {
      return { ok: false, reason: 'Please provide a patient name (at least 2 characters).' };
    }
    if (!patient_phone || !/^\+?[0-9\s-]{8,15}$/.test(String(patient_phone).trim())) {
      return { ok: false, reason: 'Please provide a valid phone number (8–15 digits).' };
    }
    if (state_version !== undefined && Number(state_version) !== state.state_version) {
      return {
        ok: false,
        reason: `Page state changed (expected version ${state.state_version}, got ${state_version}). Re-check booking details.`
      };
    }
    const plan = computePrepPlan();
    if (expected_total_inr !== undefined && Number(expected_total_inr) !== plan.total_fee_inr) {
      return {
        ok: false,
        reason: `Total fee mismatch (expected ₹${plan.total_fee_inr}, got ₹${expected_total_inr}).`
      };
    }
    return {
      ok: true,
      summary: {
        patient_name: String(patient_name).trim(),
        patient_phone: String(patient_phone).trim(),
        slot_label: slot.label,
        slot_iso: slot.start_iso,
        tests: plan.tests.map((t) => t.name),
        total_fee_inr: plan.total_fee_inr,
        report_ready_label: plan.report_ready_label,
        report_ready_at: plan.report_ready_at,
        prep_conflicts_count: plan.prep_conflicts.length,
        medication_warnings_count: plan.medication_warnings.length
      }
    };
  }

  const confirmBooking = registry.guardAction({
    name: 'confirm_lab_booking',
    effect: 'irreversible',
    preconditions: [
      requireStateVersion(() => state.state_version),
      requireSafetyClearance({
        id: 'lab_booking_readiness',
        description: 'Validates test selection, slot compatibility, fee agreement, and contact fields.',
        evaluateRisk: (args) => {
          const check = validateBooking(args);
          if (!check.ok) {
            return { blocked: true, reason: check.reason };
          }
          return { blocked: false, note: 'Booking pre-check passed.' };
        }
      })
    ],
    execute({ patient_name, patient_phone }) {
      const slot = getSlotById(state.selected_slot_id);
      const plan = computePrepPlan();
      slot.remaining_spots -= 1;

      const booking = {
        booking_id: `LAB-2027-${String(state.bookings.length + 1).padStart(3, '0')}`,
        patient_name: String(patient_name).trim(),
        patient_phone: String(patient_phone).trim(),
        slot_id: slot.id,
        slot_label: slot.label,
        slot_iso: slot.start_iso,
        tests: plan.tests,
        total_fee_inr: plan.total_fee_inr,
        report_ready_at: plan.report_ready_at,
        report_ready_label: plan.report_ready_label,
        handoff_for_clinic: plan.handoff_for_clinic
      };

      state.bookings.push(booking);
      state.state_version += 1;

      return {
        ok: true,
        state_version: state.state_version,
        booking
      };
    }
  });

  return {
    getState,
    computePrepPlan,
    setSelectedTests,
    setMedications,
    selectSlot,
    validateBooking,
    confirmBooking
  };
}