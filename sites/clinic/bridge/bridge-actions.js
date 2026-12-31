import { DOCTORS } from '../data.js';
import { createClinicPage } from '../clinicEngine.js';

const PARTNER_LINKS = {
  clearprep_diagnostics: 'https://careprep-lab.vercel.app/',
  medmatch_pharmacy: 'https://careprep-pharmacy.vercel.app/'
};

class BridgeActions {
  // Exact origins allowed to read clinic schedule & policy (Lab hub + Pharmacy peer, enabling 2-hop calls)
  static CALLERS = [
    'https://careprep-lab.vercel.app',
    'https://careprep-pharmacy.vercel.app'
  ];

  static registerActions(actions) {
    actions.register(BridgeActions.getClinicStateAction());
    actions.register(BridgeActions.getFollowupSlotsAfterAction());
    actions.register(BridgeActions.checkDoctorBrandApprovalAction());
  }

  static getClinicStateAction() {
    return {
      name: 'get_clinic_state',
      description:
        'Read public clinic doctors, consultation fees, follow-up buffer minutes, available slot times, and partner_links. Changes nothing and returns no visitor data.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      },
      execute() {
        const s = createClinicPage().getState();
        return {
          ok: true,
          clinic: s.clinic,
          doctors: s.doctors,
          buffer_minutes: s.buffer_minutes,
          slots: s.slots.map(({ id, doctor_id, doctor_name, label, start_iso, remaining_spots, consultation_fee_inr }) => ({
            id,
            doctor_id,
            doctor_name,
            label,
            start_iso,
            remaining_spots,
            consultation_fee_inr
          })),
          partner_links: PARTNER_LINKS
        };
      }
    };
  }

  static getFollowupSlotsAfterAction() {
    return {
      name: 'get_followup_slots_after',
      description:
        'Return eligible and blocked follow-up slots after a lab report_ready_at ISO-8601 timestamp (enforcing the 60-minute buffer). Changes nothing.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['earliest_after_iso'],
        properties: {
          earliest_after_iso: { type: 'string', minLength: 10, maxLength: 40, description: 'ISO-8601 timestamp with timezone offset.' },
          doctor_id: { type: 'string', enum: DOCTORS.map((d) => d.id), description: 'Optional doctor ID filter.' }
        }
      },
      execute(args) {
        return createClinicPage().getFollowupSlotsAfter(args);
      }
    };
  }

  static checkDoctorBrandApprovalAction() {
    return {
      name: 'check_doctor_brand_approval',
      description:
        'Check a doctor’s policy on substituting a medicine brand for a given active_salt and optional proposed_manufacturer. Returns approved true/false and an APR- code when pre-approved. Changes nothing.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['active_salt'],
        properties: {
          doctor_id: { type: 'string', enum: DOCTORS.map((d) => d.id), description: 'Doctor ID (defaults to dr_meera_nair).' },
          active_salt: { type: 'string', minLength: 1, maxLength: 80, description: 'Active salt name.' },
          prescribed_brand: { type: 'string', maxLength: 80 },
          proposed_brand: { type: 'string', maxLength: 80 },
          proposed_manufacturer: { type: 'string', maxLength: 80 }
        }
      },
      execute(args) {
        return createClinicPage().checkDoctorBrandApproval(args);
      }
    };
  }
}

export const registerActions = BridgeActions.registerActions;