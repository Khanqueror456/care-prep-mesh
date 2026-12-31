import { App } from './app.js';

const PARTNER_LINKS = {
  clearprep_diagnostics: 'https://careprep-lab.vercel.app/',
  pulsecare_clinic: 'https://careprep-clinic.vercel.app/'
};

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getPharmacyStateAction());
    actions.register(SiteActions.checkBrandStockAction());
    actions.register(SiteActions.findExactSaltAlternativesAction());
    actions.register(SiteActions.selectMedicineAction());
    actions.register(SiteActions.recordDoctorApprovalAction());
    actions.register(SiteActions.reservePickupAction());
  }

  static getPharmacyStateAction() {
    return {
      name: 'get_pharmacy_state',
      description:
        'Read the full pharmacy inventory (exact brand names, manufacturers, active salts, strengths, MRPs, NTI flags, per-branch stock), branches, active_selection, state_version, reservations, and partner_links. Call it before answering about medicines, prices, stock, or partner links, and again in each turn that reserves a pickup.',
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

  static checkBrandStockAction() {
    return {
      name: 'check_brand_stock',
      description:
        'Check per-branch stock for a specific medicine brand and optional manufacturer/strength, returning exact_matches, exact_salt_alternatives, and NTI brand-substitution warnings.',
      effect: 'read',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['brand'],
        properties: {
          brand: { type: 'string', minLength: 1, maxLength: 80, description: 'Prescribed brand name, e.g., Thyronorm.' },
          manufacturer: { type: 'string', maxLength: 80, description: 'Optional company/manufacturer, e.g., Abbott.' },
          strength: { type: 'string', maxLength: 40, description: 'Optional strength, e.g., 50mcg.' }
        }
      },
      execute(args) {
        return App.page.checkBrandStock(args);
      }
    };
  }

  static findExactSaltAlternativesAction() {
    return {
      name: 'find_exact_salt_alternatives',
      description:
        'Find medicines sharing the same active_salt (and optional strength), marking whether switching requires doctor approval.',
      effect: 'read',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['active_salt'],
        properties: {
          active_salt: { type: 'string', minLength: 1, maxLength: 80, description: 'Active ingredient name, e.g., Levothyroxine Sodium.' },
          strength: { type: 'string', maxLength: 40, description: 'Optional dosage strength, e.g., 50mcg.' },
          exclude_id: { type: 'string', maxLength: 80, description: 'Optional item ID to exclude.' }
        }
      },
      execute(args) {
        return App.page.findExactSaltAlternatives(args);
      }
    };
  }

  static selectMedicineAction() {
    return {
      name: 'select_medicine_for_pickup',
      description:
        'Call it only when the visitor asks, using IDs from website_get_pharmacy_state or website_check_brand_stock. Selects a medicine item and in-stock branch for pickup, tracking prescribed_item_id separately so NTI substitution checks work accurately. Bumps state_version.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['selected_item_id', 'branch_id'],
        properties: {
          prescribed_item_id: { type: 'string', enum: App.itemIds(), description: 'Original prescribed item ID if substituting.' },
          selected_item_id: { type: 'string', enum: App.itemIds(), description: 'Item ID to reserve for pickup.' },
          branch_id: { type: 'string', enum: App.branchIds(), description: 'Branch ID with sufficient stock.' },
          quantity: { type: 'integer', minimum: 1, maximum: 10, description: 'Number of packs (default 1).' }
        }
      },
      execute(args) {
        const res = App.page.selectMedicineForPickup(args);
        App.render();
        return res;
      }
    };
  }

  static recordDoctorApprovalAction() {
    return {
      name: 'record_doctor_approval',
      description:
        'Call it only when the visitor asks and provides a verified APR- approval_code returned by the Clinic peer or their doctor. Records brand-substitution approval for the currently selected item and bumps state_version.',
      effect: 'write',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['approval_code', 'approved_item_id', 'doctor_name'],
        properties: {
          approval_code: { type: 'string', minLength: 6, maxLength: 40, description: 'APR- approval token from the clinic.' },
          approved_item_id: { type: 'string', enum: App.itemIds(), description: 'Item ID approved by the doctor.' },
          doctor_name: { type: 'string', minLength: 2, maxLength: 80, description: 'Approving doctor name.' }
        }
      },
      execute(args) {
        const res = App.page.recordDoctorApproval(args);
        App.render();
        return res;
      }
    };
  }

  static reservePickupAction() {
    return {
      name: 'reserve_medicine_pickup',
      description:
        'Reserve the currently selected medicine for branch pickup. First ask for patient_name and patient_phone if missing. In the turn you call it, read website_get_pharmacy_state first so state_version and expected_total_inr match. The site guardrail blocks unapproved NTI brand substitutions. The browser asks the visitor to confirm before executing.',
      effect: 'irreversible',
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['patient_name', 'patient_phone', 'state_version', 'expected_total_inr'],
        properties: {
          patient_name: { type: 'string', minLength: 2, maxLength: 80, description: 'Pickup contact name.' },
          patient_phone: { type: 'string', minLength: 8, maxLength: 15, description: 'Pickup phone number (8–15 digits).' },
          state_version: { type: 'integer', minimum: 1, description: 'Latest state_version from this turn.' },
          expected_total_inr: { type: 'number', minimum: 0, description: 'Exact total_inr from active_selection.' }
        }
      },
      execute(args) {
        const res = App.page.reserveMedicinePickup(args);
        App.render();
        return res;
      }
    };
  }
}

export const registerActions = SiteActions.registerActions;