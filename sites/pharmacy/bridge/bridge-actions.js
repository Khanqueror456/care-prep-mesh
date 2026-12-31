import { createPharmacyPage } from '../pharmacyEngine.js';

const PARTNER_LINKS = {
  clearprep_diagnostics: 'https://careprep-lab.vercel.app/',
  pulsecare_clinic: 'https://careprep-clinic.vercel.app/'
};

class BridgeActions {
  // Exact origins allowed to read public pharmacy stock (Lab hub + Clinic peer)
  static CALLERS = [
    'https://careprep-lab.vercel.app',
    'https://careprep-clinic.vercel.app'
  ];

  static registerActions(actions) {
    actions.register(BridgeActions.getPharmacyStateAction());
    actions.register(BridgeActions.checkBrandStockAction());
    actions.register(BridgeActions.findExactSaltAlternativesAction());
  }

  static getPharmacyStateAction() {
    return {
      name: 'get_pharmacy_state',
      description:
        'Read the public pharmacy catalog (exact brand names, manufacturers, active salts, strengths, MRPs, NTI flags, per-branch stock), branches, and partner_links. Changes nothing and returns no visitor data.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: 'object',
        properties: {},
        additionalProperties: false
      },
      execute() {
        const s = createPharmacyPage().getState();
        return {
          ok: true,
          pharmacy: s.pharmacy,
          branches: s.branches,
          inventory: s.inventory,
          partner_links: PARTNER_LINKS
        };
      }
    };
  }

  static checkBrandStockAction() {
    return {
      name: 'check_brand_stock',
      description:
        'Check per-branch stock for a specific medicine brand and optional manufacturer/strength, returning exact_matches, exact_salt_alternatives, and NTI brand-substitution warnings. Changes nothing.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['brand'],
        properties: {
          brand: { type: 'string', minLength: 1, maxLength: 80, description: 'Prescribed brand name.' },
          manufacturer: { type: 'string', maxLength: 80, description: 'Optional company/manufacturer.' },
          strength: { type: 'string', maxLength: 40, description: 'Optional strength.' }
        }
      },
      execute(args) {
        return createPharmacyPage().checkBrandStock(args);
      }
    };
  }

  static findExactSaltAlternativesAction() {
    return {
      name: 'find_exact_salt_alternatives',
      description:
        'Find medicines sharing the same active_salt (and optional strength), flagging whether brand switching requires doctor approval. Changes nothing.',
      effect: 'read',
      availability: 'bridge',
      callerOrigins: BridgeActions.CALLERS,
      inputSchema: {
        type: 'object',
        additionalProperties: false,
        required: ['active_salt'],
        properties: {
          active_salt: { type: 'string', minLength: 1, maxLength: 80, description: 'Active ingredient name.' },
          strength: { type: 'string', maxLength: 40, description: 'Optional dosage strength.' },
          exclude_id: { type: 'string', maxLength: 80, description: 'Optional item ID to exclude.' }
        }
      },
      execute(args) {
        return createPharmacyPage().findExactSaltAlternatives(args);
      }
    };
  }
}

export const registerActions = BridgeActions.registerActions;