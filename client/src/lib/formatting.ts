export const DHAKA_NEIGHBORHOODS = [
  'Dhanmondi',
  'Uttara',
  'Mirpur',
  'Mohammadpur',
  'Bashundhara',
  'Badda',
  'Khilgaon',
  'Banani',
  'Gulshan',
  'Rampura',
  'Lalmatia',
  'Tejgaon',
] as const;

export const AMENITY_LABELS: Record<string, string> = {
  WATER_SUPPLY: 'Water supply',
  LIFT: 'Lift / Elevator',
  BACKUP_POWER: 'Backup power',
  BALCONY: 'Balcony',
  PARKING: 'Parking',
  CCTV_COMMON_AREAS: 'CCTV (common areas)',
  INTERNET_READY: 'Internet ready',
  WHEELCHAIR_ACCESS: 'Wheelchair access',
};

export function formatBdtFromMinor(minorAmount: number | null | undefined, currency = 'BDT'): string {
  if (minorAmount === null || minorAmount === undefined) {
    return 'Not specified';
  }
  const major = Math.trunc(minorAmount / 100);
  const rem = Math.abs(minorAmount % 100);
  const formatted = major.toLocaleString('en-US');
  return rem === 0 ? `${currency} ${formatted}` : `${currency} ${formatted}.${String(rem).padStart(2, '0')}`;
}

export function formatEnumLabel(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
