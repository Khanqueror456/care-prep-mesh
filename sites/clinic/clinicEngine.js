import { CLINIC_INFO, DOCTORS, INITIAL_FOLLOWUP_SLOTS } from './data.js';
import { createGuardrailRegistry } from './lib/action-guardrails/guardrails.js';
import {
  requireStateVersion,
  requireTimestampAfter,
  requireSafetyClearance
} from './lib/action-guardrails/rules.js';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const BUFFER_MINUTES = CLINIC_INFO.followup_buffer_minutes;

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
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(new Date(ms)) + ' IST'
  );
}

function toPolicyKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

const SALT_ALIASES = {
  levothyroxine: 'levothyroxine_sodium',
  metformin: 'metformin_hydrochloride',
  warfarin: 'warfarin_sodium'
};

export function createClinicPage() {
  const registry = createGuardrailRegistry();

  const state = {
    state_version: 1,
    earliest_after_iso: null,
    selected_doctor_id: null,
    selected_slot_id: null,
    slots: INITIAL_FOLLOWUP_SLOTS.map((s) => ({ ...s })),
    bookings: []
  };

  function getDoctorById(id) {
    return DOCTORS.find((d) => d.id === id) || null;
  }

  function getSlotById(id) {
    return state.slots.find((s) => s.id === id) || null;
  }

  function computeMinAllowedMs(earliestIso) {
    if (!earliestIso) return null;
    const ms = Date.parse(earliestIso);
    if (Number.isNaN(ms)) return null;
    return ms + BUFFER_MINUTES * 60 * 1000;
  }

  function annotateSlots(earliestIso = state.earliest_after_iso, doctorId = null) {
    const minMs = computeMinAllowedMs(earliestIso);

    return state.slots
      .filter((s) => !doctorId || s.doctor_id === doctorId)
      .map((s) => {
        const doctor = getDoctorById(s.doctor_id);
        const slotMs = Date.parse(s.start_iso);
        let eligible = s.remaining_spots > 0;
        let blocked_reason = null;

        if (s.remaining_spots <= 0) {
          eligible = false;
          blocked_reason = 'Slot is full.';
        } else if (minMs === null) {
          eligible = false;
          blocked_reason = 'Waiting for verified lab report_ready_at timestamp.';
        } else if (slotMs < minMs) {
          const minLabel = formatIstReadable(toIstIsoString(minMs));
          eligible = false;
          blocked_reason = `Too early for report review (earliest allowed with ${BUFFER_MINUTES}m buffer: ${minLabel}).`;
        }

        return {
          ...s,
          doctor_name: doctor?.name || s.doctor_id,
          specialty: doctor?.specialty || '',
          consultation_fee_inr: doctor?.consultation_fee_inr ?? 0,
          eligible,
          blocked_reason
        };
      });
  }

  function getState() {
    const minMs = computeMinAllowedMs(state.earliest_after_iso);
    const min_allowed_followup_iso = minMs !== null ? toIstIsoString(minMs) : null;

    return {
      ok: true,
      clinic: CLINIC_INFO,
      state_version: state.state_version,
      doctors: DOCTORS.map(({ id, name, specialty, consultation_fee_inr }) => ({
        id,
        name,
        specialty,
        consultation_fee_inr
      })),
      earliest_after_iso: state.earliest_after_iso,
      earliest_after_label: state.earliest_after_iso
        ? formatIstReadable(state.earliest_after_iso)
        : null,
      min_allowed_followup_iso,
      min_allowed_followup_label: min_allowed_followup_iso
        ? formatIstReadable(min_allowed_followup_iso)
        : null,
      buffer_minutes: BUFFER_MINUTES,
      selected_doctor_id: state.selected_doctor_id,
      selected_slot_id: state.selected_slot_id,
      slots: annotateSlots(),
      bookings: [...state.bookings],
      guardrail_receipts: registry.getReceipts()
    };
  }

  const setReportGate = registry.guardAction({
    name: 'set_report_gate',
    effect: 'write',
    preconditions: [
      requireSafetyClearance({
        id: 'valid_report_timestamp',
        description: 'Validates ISO-8601 lab report release timestamp.',
        evaluateRisk: ({ earliest_after_iso }) => {
          const ms = Date.parse(earliest_after_iso);
          if (!earliest_after_iso || Number.isNaN(ms)) {
            return {
              blocked: true,
              reason: 'Provide a valid ISO-8601 timestamp for earliest_after_iso (for example, 2027-01-13T12:30:00+05:30).'
            };
          }
          return { blocked: false, note: `Validated report_ready_at=${earliest_after_iso}` };
        }
      })
    ],
    execute({ earliest_after_iso }) {
      state.earliest_after_iso = earliest_after_iso;
      state.state_version += 1;

      const minMs = computeMinAllowedMs(earliest_after_iso);
      let cleared_slot_notice = null;
      if (state.selected_slot_id) {
        const selected = getSlotById(state.selected_slot_id);
        if (!selected || Date.parse(selected.start_iso) < minMs) {
          cleared_slot_notice =
            `Cleared previously selected slot (${state.selected_slot_id}) because it falls before the report-ready window.`;
          state.selected_slot_id = null;
          state.selected_doctor_id = null;
        }
      }

      const annotated = annotateSlots(earliest_after_iso);
      return {
        ok: true,
        state_version: state.state_version,
        earliest_after_iso: state.earliest_after_iso,
        min_allowed_followup_iso: toIstIsoString(minMs),
        cleared_slot_notice,
        eligible_slot_ids: annotated.filter((s) => s.eligible).map((s) => s.id)
      };
    }
  });

  function getFollowupSlotsAfter({ earliest_after_iso = state.earliest_after_iso, doctor_id = null } = {}) {
    const minMs = computeMinAllowedMs(earliest_after_iso);
    if (minMs === null) {
      return {
        ok: false,
        reason: 'Provide a valid earliest_after_iso timestamp from the diagnostic lab before querying follow-up slots.'
      };
    }

    const annotated = annotateSlots(earliest_after_iso, doctor_id);
    return {
      ok: true,
      earliest_after_iso,
      buffer_minutes: BUFFER_MINUTES,
      min_allowed_followup_iso: toIstIsoString(minMs),
      min_allowed_followup_label: formatIstReadable(toIstIsoString(minMs)),
      eligible_slots: annotated.filter((s) => s.eligible),
      blocked_slots: annotated.filter((s) => !s.eligible)
    };
  }

  function checkDoctorBrandApproval({
    doctor_id = 'dr_meera_nair',
    active_salt,
    prescribed_brand = '',
    proposed_brand = '',
    proposed_manufacturer = ''
  } = {}) {
    const doctor = getDoctorById(doctor_id);
    if (!doctor) {
      return { ok: false, reason: `Unknown doctor_id "${doctor_id}".` };
    }
    const rawSaltKey = toPolicyKey(active_salt);
    if (!rawSaltKey) {
      return { ok: false, reason: 'Please provide an active_salt name.' };
    }
    const saltKey = SALT_ALIASES[rawSaltKey] || rawSaltKey;

    const policy = doctor.approves_substitutions[saltKey];
    if (!policy) {
      return {
        ok: true,
        doctor_id: doctor.id,
        doctor_name: doctor.name,
        active_salt,
        approved: false,
        approval_code: null,
        reason: `No pre-approved substitution policy on file for ${active_salt} under ${doctor.name}; confirm directly during consultation.`
      };
    }

    const mfgMatches =
      !policy.approved_manufacturers ||
      !proposed_manufacturer ||
      policy.approved_manufacturers.some(
        (m) => m.toLowerCase() === String(proposed_manufacturer).trim().toLowerCase()
      );

    if (policy.allowed && mfgMatches) {
      const docCode = doctor.id.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      const saltCode = saltKey.toUpperCase().slice(0, 4);
      return {
        ok: true,
        doctor_id: doctor.id,
        doctor_name: doctor.name,
        active_salt,
        prescribed_brand: prescribed_brand || null,
        proposed_brand: proposed_brand || null,
        approved: true,
        approval_code: `APR-${docCode}-${saltCode}`,
        note: policy.note
      };
    }

    return {
      ok: true,
      doctor_id: doctor.id,
      doctor_name: doctor.name,
      active_salt,
      prescribed_brand: prescribed_brand || null,
      proposed_brand: proposed_brand || null,
      approved: false,
      approval_code: null,
      reason: policy.note
    };
  }

  const selectSlotGuarded = registry.guardAction({
    name: 'select_followup_slot',
    effect: 'write',
    preconditions: [
      requireSafetyClearance({
        id: 'clinic_slot_availability',
        description: 'Ensures follow-up slot exists and has spots remaining.',
        evaluateRisk: ({ slot_id }) => {
          const slot = getSlotById(slot_id);
          if (!slot) {
            return {
              blocked: true,
              reason: `Unknown slot_id "${slot_id}".`,
              requiredStep: 'Call get_followup_slots_after to view valid clinic slot IDs.'
            };
          }
          if (slot.remaining_spots <= 0) {
            return { blocked: true, reason: `Slot "${slot.label}" is full.` };
          }
          return { blocked: false, note: `Slot ${slot.label} is open.` };
        }
      }),
      requireTimestampAfter({
        id: 'report_ready_gate',
        slotArgKey: 'slot_iso',
        prerequisiteArgKey: 'earliest_after_iso',
        bufferMinutes: BUFFER_MINUTES,
        prerequisiteLabel: 'diagnostic lab report release'
      })
    ],
    execute({ slot_id, earliest_after_iso }) {
      const slot = getSlotById(slot_id);
      state.earliest_after_iso = earliest_after_iso;
      state.selected_slot_id = slot.id;
      state.selected_doctor_id = slot.doctor_id;
      state.state_version += 1;

      const doctor = getDoctorById(slot.doctor_id);
      return {
        ok: true,
        state_version: state.state_version,
        earliest_after_iso: state.earliest_after_iso,
        selected_slot_id: slot.id,
        selected_slot_label: slot.label,
        doctor_name: doctor.name,
        consultation_fee_inr: doctor.consultation_fee_inr
      };
    }
  });

  function selectSlot(args = {}) {
    const slot = getSlotById(args.slot_id);
    return selectSlotGuarded({
      ...args,
      slot_iso: slot ? slot.start_iso : '',
      earliest_after_iso: args.earliest_after_iso || state.earliest_after_iso || ''
    });
  }

  function validateBooking({
    patient_name,
    patient_phone,
    state_version,
    expected_fee_inr,
    earliest_after_iso = state.earliest_after_iso
  } = {}) {
    if (!state.selected_slot_id) {
      return { ok: false, reason: 'No follow-up slot selected. Choose an eligible slot first.' };
    }
    const slot = getSlotById(state.selected_slot_id);
    if (!slot || slot.remaining_spots <= 0) {
      return { ok: false, reason: 'Selected clinic slot is no longer available.' };
    }
    const doctor = getDoctorById(slot.doctor_id);
    if (!patient_name || String(patient_name).trim().length < 2) {
      return { ok: false, reason: 'Please provide a patient name (at least 2 characters).' };
    }
    if (!patient_phone || !/^\+?[0-9\s-]{8,15}$/.test(String(patient_phone).trim())) {
      return { ok: false, reason: 'Please provide a valid phone number (8–15 digits).' };
    }
    if (state_version !== undefined && Number(state_version) !== state.state_version) {
      return {
        ok: false,
        reason: `Page state changed (expected version ${state.state_version}, got ${state_version}). Re-check follow-up details.`
      };
    }
    if (expected_fee_inr !== undefined && Number(expected_fee_inr) !== doctor.consultation_fee_inr) {
      return {
        ok: false,
        reason: `Consultation fee mismatch (expected ₹${doctor.consultation_fee_inr}, got ₹${expected_fee_inr}).`
      };
    }

    return {
      ok: true,
      summary: {
        patient_name: String(patient_name).trim(),
        patient_phone: String(patient_phone).trim(),
        doctor_name: doctor.name,
        specialty: doctor.specialty,
        slot_label: slot.label,
        slot_iso: slot.start_iso,
        consultation_fee_inr: doctor.consultation_fee_inr,
        earliest_after_iso
      }
    };
  }

  const confirmBookingGuarded = registry.guardAction({
    name: 'confirm_followup_booking',
    effect: 'irreversible',
    preconditions: [
      requireStateVersion(() => state.state_version),
      requireSafetyClearance({
        id: 'clinic_booking_readiness',
        description: 'Validates slot selection, availability, fee agreement, and contact fields.',
        evaluateRisk: (args) => {
          const check = validateBooking(args);
          if (!check.ok) return { blocked: true, reason: check.reason };
          return { blocked: false, note: 'Clinic booking pre-check passed.' };
        }
      }),
      requireTimestampAfter({
        id: 'report_ready_gate',
        slotArgKey: 'slot_iso',
        prerequisiteArgKey: 'earliest_after_iso',
        bufferMinutes: BUFFER_MINUTES,
        prerequisiteLabel: 'diagnostic lab report release'
      })
    ],
    execute({ patient_name, patient_phone, earliest_after_iso }) {
      const slot = getSlotById(state.selected_slot_id);
      const doctor = getDoctorById(slot.doctor_id);
      slot.remaining_spots -= 1;

      const booking = {
        booking_id: `CLN-2027-${String(state.bookings.length + 1).padStart(3, '0')}`,
        patient_name: String(patient_name).trim(),
        patient_phone: String(patient_phone).trim(),
        doctor_id: doctor.id,
        doctor_name: doctor.name,
        specialty: doctor.specialty,
        slot_id: slot.id,
        slot_label: slot.label,
        slot_iso: slot.start_iso,
        consultation_fee_inr: doctor.consultation_fee_inr,
        verified_after_report_iso: earliest_after_iso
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

  function confirmBooking(args = {}) {
    const slot = getSlotById(args.slot_id || state.selected_slot_id);
    return confirmBookingGuarded({
      ...args,
      slot_id: args.slot_id || state.selected_slot_id,
      slot_iso: slot ? slot.start_iso : '',
      earliest_after_iso: args.earliest_after_iso || state.earliest_after_iso || ''
    });
  }

  return {
    getState,
    setReportGate,
    getFollowupSlotsAfter,
    checkDoctorBrandApproval,
    selectSlot,
    validateBooking,
    confirmBooking
  };
}