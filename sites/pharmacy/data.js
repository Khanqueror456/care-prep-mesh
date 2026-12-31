export const PHARMACY_INFO = {
  name: 'MedMatch Pharmacy',
  city: 'Bengaluru',
  hours: 'Mon–Sun, 08:00 AM – 10:00 PM IST',
  currency: 'INR'
};

export const PHARMACY_BRANCHES = [
  {
    id: 'main_indiranagar',
    name: 'Indiranagar 100ft Rd (Main Branch)',
    address: '100 Feet Road, Indiranagar, Bengaluru'
  },
  {
    id: 'branch_ulsoor',
    name: 'Ulsoor Lake Branch',
    address: 'Cambridge Layout, Ulsoor, Bengaluru'
  }
];

export const INITIAL_INVENTORY = [
  {
    id: 'thyronorm_50_abbott',
    brand: 'Thyronorm 50mcg',
    manufacturer: 'Abbott',
    active_salt: 'Levothyroxine Sodium',
    strength: '50mcg',
    pack_size: '100 tablets',
    mrp_inr: 185,
    is_nti: true,
    nti_note:
      'Narrow Therapeutic Index (NTI) thyroid medication: minor bioavailability differences between manufacturers can shift TSH levels, so brand switching typically requires doctor approval.',
    stock: {
      main_indiranagar: 0,
      branch_ulsoor: 3
    }
  },
  {
    id: 'eltroxin_50_gsk',
    brand: 'Eltroxin 50mcg',
    manufacturer: 'GSK',
    active_salt: 'Levothyroxine Sodium',
    strength: '50mcg',
    pack_size: '120 tablets',
    mrp_inr: 210,
    is_nti: true,
    nti_note:
      'Narrow Therapeutic Index (NTI) thyroid medication: minor bioavailability differences between manufacturers can shift TSH levels, so brand switching typically requires doctor approval.',
    stock: {
      main_indiranagar: 6,
      branch_ulsoor: 4
    }
  },
  {
    id: 'thyrox_50_macleods',
    brand: 'Thyrox 50mcg',
    manufacturer: 'Macleods',
    active_salt: 'Levothyroxine Sodium',
    strength: '50mcg',
    pack_size: '100 tablets',
    mrp_inr: 165,
    is_nti: true,
    nti_note:
      'Narrow Therapeutic Index (NTI) thyroid medication: minor bioavailability differences between manufacturers can shift TSH levels, so brand switching typically requires doctor approval.',
    stock: {
      main_indiranagar: 2,
      branch_ulsoor: 0
    }
  },
  {
    id: 'glycomet_500_usv',
    brand: 'Glycomet 500mg',
    manufacturer: 'USV',
    active_salt: 'Metformin Hydrochloride',
    strength: '500mg',
    pack_size: '10 tablets',
    mrp_inr: 25,
    is_nti: false,
    nti_note: null,
    stock: {
      main_indiranagar: 18,
      branch_ulsoor: 12
    }
  },
  {
    id: 'glucophage_500_merck',
    brand: 'Glucophage 500mg',
    manufacturer: 'Merck',
    active_salt: 'Metformin Hydrochloride',
    strength: '500mg',
    pack_size: '10 tablets',
    mrp_inr: 48,
    is_nti: false,
    nti_note: null,
    stock: {
      main_indiranagar: 0,
      branch_ulsoor: 9
    }
  },
  {
    id: 'ecosprin_75_usv',
    brand: 'Ecosprin 75mg',
    manufacturer: 'USV',
    active_salt: 'Aspirin',
    strength: '75mg',
    pack_size: '14 tablets',
    mrp_inr: 7,
    is_nti: false,
    nti_note: null,
    stock: {
      main_indiranagar: 25,
      branch_ulsoor: 10
    }
  },
  {
    id: 'warf_5_cipla',
    brand: 'Warf 5mg',
    manufacturer: 'Cipla',
    active_salt: 'Warfarin Sodium',
    strength: '5mg',
    pack_size: '10 tablets',
    mrp_inr: 38,
    is_nti: true,
    nti_note:
      'Narrow Therapeutic Index (NTI) anticoagulant: brand switching can affect INR stability and usually requires physician approval plus lab monitoring.',
    stock: {
      main_indiranagar: 0,
      branch_ulsoor: 5
    }
  },
  {
    id: 'acitrom_2_abbott',
    brand: 'Acitrom 2mg',
    manufacturer: 'Abbott',
    active_salt: 'Nicoumalone',
    strength: '2mg',
    pack_size: '30 tablets',
    mrp_inr: 310,
    is_nti: true,
    nti_note:
      'Narrow Therapeutic Index (NTI) anticoagulant: maintain the prescribed manufacturer unless your doctor approves a change.',
    stock: {
      main_indiranagar: 4,
      branch_ulsoor: 2
    }
  }
];