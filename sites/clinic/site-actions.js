import { App } from './app.js';

const PARTNER_LINKS = {
  clearprep_diagnostics: 'https://careprep-lab.vercel.app/',
  medmatch_pharmacy: 'https://careprep-pharmacy.vercel.app/'
};

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getClinicStateAction());
    actions.register(SiteActions.getFollowupSlotsAfterAction());
    actions.register(SiteActions.checkDoctorBrandApprovalAction());
    actions.register(SiteActions.setReportGateAction());
    actions.register(SiteActions.selectSlotAction());
    actions.register(SiteActions.confirmBookingAction());
  }

  static getClinicStateAction() {
    return {
      name: 'get_clinic_state',
      description:
        'Read clinic doctors, consultation fees, followup buffer minutes, current earliest_after_iso report gate, all slots (with eligible/blocked_reason flags), state_version, bookings, and partner_links. Call it before answering about doctors, slots, fees, or partner links, and again in each turn that confirms a booking.',
      effect: 'read',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      },
      execute() {
        return {
          ...App.page.getState(),
          partner_links: PARTNER_LINKS
        };
      }
    };
  }

  static getFollowupSlotsAfterAction() {
    return {
      name: 'get_followup_slots_after',
      description:
        'Return eligible and blocked follow-up appointment slots given a lab report_ready_at ISO-8601 timestamp (enforcing the clinic 60-minute buffer). Optional doctor_id filter.',
      effect: 'read',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['earliest_after_iso'],
        properties: {
          earliest_after_iso: { type: 'string', minLength: 10, maxLength: 40, description: 'ISO-8601 timestamp with timezone offset from the diagnostic lab.' },
          doctor_id: { type: 'string', enum: App.doctorIds(), description: 'Optional doctor ID filter.' }
        }
      },
      execute(args) {
        return App.page.getFollowupSlotsAfter(args);
      }
    };
  }

  static checkDoctorBrandApprovalAction() {
    return {
      name: 'check_doctor_brand_approval',
      description:
        'Check a doctor’s deterministic policy on substituting a medicine brand for a given active_salt and optional proposed_manufacturer. Returns approved true/false and an APR- code when pre-approved.',
      effect: 'read',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['active_salt'],
        properties: {
          doctor_id: { type: 'string', enum: App.doctorIds(), description: 'Doctor ID (defaults to dr_meera_nair).' },
          active_salt: { type: 'string', minLength: 1, maxLength: 80, description: 'Active salt name.' },
          prescribed_brand: { type: 'string', maxLength: 80 },
          proposed_brand: { type: 'string', maxLength: 80 },
          proposed_manufacturer: { type: 'string', maxLength: 80 }
        }
      },
      execute(args) {
        return App.page.checkDoctorBrandApproval(args);
      }
    };
  }

  static setReportGateAction() {
    return {
      name: 'set_report_gate',
      description:
        'Call it only when the visitor asks and provides a verified lab report_ready_at ISO-8601 timestamp. Updates the page report gate, clears any slot that becomes too early, and bumps state_version.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['earliest_after_iso'],
        properties: {
          earliest_after_iso: { type: 'string', minLength: 10, maxLength: 40, description: 'ISO-8601 timestamp with timezone offset.' }
        }
      },
      execute(args) {
        const res = App.page.setReportGate(args);
        App.render();
        return res;
      }
    };
  }

  static selectSlotAction() {
    return {
      name: 'select_followup_slot',
      description:
        'Call it only when the visitor asks. Select a follow-up slot from website_get_clinic_state or website_get_followup_slots_after. The report_ready_gate guardrail blocks any slot earlier than earliest_after_iso plus the 60-minute buffer. Bumps state_version.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['slot_id'],
        properties: {
          slot_id: { type: 'string', enum: App.slotIds(), description: 'Clinic slot ID.' },
          earliest_after_iso: { type: 'string', minLength: 10, maxLength: 40, description: 'Optional ISO-8601 report_ready_at timestamp.' }
        }
      },
      execute(args) {
        const res = App.page.selectSlot(args);
        App.render();
        return res;
      }
    };
  }

  static confirmBookingAction() {
    return {
      name: 'confirm_followup_booking',
      description:
        'Confirm the selected report-review follow-up appointment. First ask for patient_name and patient_phone if missing. In the turn you call it, read website_get_clinic_state first so state_version and expected_fee_inr match. The browser asks the visitor to confirm before executing.',
      effect: 'irreversible',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['patient_name', 'patient_phone', 'state_version', 'expected_fee_inr'],
        properties: {
          patient_name: { type: 'string', minLength: 2, maxLength: 80, description: 'Patient full name.' },
          patient_phone: { type: 'string', minLength: 8, maxLength: 15, description: 'Contact phone number (8–15 digits).' },
          state_version: { type: 'integer', minimum: 1, description: 'Latest state_version from this turn.' },
          expected_fee_inr: { type: 'number', minimum: 0, description: 'Exact consultation_fee_inr for the selected doctor.' },
          earliest_after_iso: { type: 'string', minLength: 10, maxLength: 40, description: 'Optional verified report_ready_at timestamp.' }
        }
      },
      execute(args) {
        const res = App.page.confirmBooking(args);
        App.render();
        return res;
      }
    };
  }
}

export const registerActions = SiteActions.registerActions;