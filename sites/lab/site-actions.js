import { App } from './app.js';

const PARTNER_LINKS = {
  medmatch_pharmacy: 'https://careprep-pharmacy.vercel.app/',
  pulsecare_clinic: 'https://careprep-clinic.vercel.app/'
};

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getLabStateAction());
    actions.register(SiteActions.setSelectedTestsAction());
    actions.register(SiteActions.setMedicationsAction());
    actions.register(SiteActions.selectSlotAction());
    actions.register(SiteActions.confirmBookingAction());
  }

  static getLabStateAction() {
    return {
      name: 'get_lab_state',
      description:
        'Read the diagnostic test catalog (IDs, fees, fasting rules, full-bladder flags, turnaround hours), current selected tests, local medications, available slots (with compatibility flags), computed prep_plan (conflicts, medication warnings, report_ready_at, handoff_for_clinic), current state_version, and confirmed bookings. Call this before answering about tests, prep, prices, or slots, and again in each turn that confirms a booking.',
      effect: 'read',
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      },
      execute() {
        return {
          ...App.page.getState(),
          partner_links : PARTNER_LINKS
        };
      }
    };
  }

  static setSelectedTestsAction() {
    return {
      name: 'set_selected_tests',
      description:
        'Replace the selected diagnostic tests on the page using valid test IDs from website_get_lab_state. Recomputes the prep plan, fasting/bladder conflicts, compatible slots, and total fee, and bumps state_version.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['test_ids'],
        properties: {
          test_ids: {
            type: 'array',
            items: {
              type: 'string',
              enum: App.catalogIds()
            },
            description: 'Complete list of diagnostic test IDs to select.'
          }
        }
      },
      execute(args) {
        const res = App.page.setSelectedTests({ test_ids: args.test_ids });
        App.render();
        return res;
      }
    };
  }

  static setMedicationsAction() {
    return {
      name: 'set_medications',
      description:
        'Save the visitor’s current medications locally in this browser for deterministic prep-interaction checks (for example, Thyronorm 50mcg, Metformin 500mg, Biotin). Never sent to external partner sites. Recomputes medication_warnings and bumps state_version.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['medications'],
        properties: {
          medications: {
            type: 'array',
            items: { type: 'string', minLength: 1, maxLength: 100 },
            description: 'Current medications/supplements to check against selected tests.'
          }
        }
      },
      execute(args) {
        const res = App.page.setMedications({ medications: args.medications });
        App.render();
        return res;
      }
    };
  }

  static selectSlotAction() {
    return {
      name: 'select_lab_slot',
      description:
        'Select a sample collection slot by slot_id from website_get_lab_state. The site guardrail deterministically blocks afternoon/non-fasting slots when a morning fasting panel is selected. Returns updated prep_plan including report_ready_at and handoff_for_clinic, and bumps state_version.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['slot_id'],
        properties: {
          slot_id: {
            type: 'string',
            enum: App.slotIds(),
            description: 'Slot ID from website_get_lab_state.'
          }
        }
      },
      execute(args) {
        const res = App.page.selectSlot({ slot_id: args.slot_id });
        App.render();
        return res;
      }
    };
  }

  static confirmBookingAction() {
    return {
      name: 'confirm_lab_booking',
      description:
        'Confirm the diagnostic lab booking for the currently selected tests and slot. First ask the visitor for patient_name and patient_phone if missing. In the turn you call it, read website_get_lab_state first so state_version and expected_total_inr match the current page state. The browser asks the visitor to confirm before executing.',
      effect: 'irreversible',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['patient_name', 'patient_phone', 'state_version', 'expected_total_inr'],
        properties: {
          patient_name: {
            type: 'string',
            minLength: 2,
            maxLength: 80,
            description: 'Full name of the patient.'
          },
          patient_phone: {
            type: 'string',
            minLength: 8,
            maxLength: 15,
            description: 'Patient contact phone number (8–15 digits).'
          },
          state_version: {
            type: 'integer',
            minimum: 1,
            description: 'Latest state_version from this turn.'
          },
          expected_total_inr: {
            type: 'number',
            minimum: 0,
            description: 'Exact total_fee_inr from prep_plan that the visitor expects.'
          }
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