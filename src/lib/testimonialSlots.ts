export type TestimonialSlotKind = 'logo' | 'avatar';

export interface TestimonialSlot {
  key: string;
  label: string;
  kind: TestimonialSlotKind;
  shape: 'rect' | 'circle';
  group: 'card' | 'carousel';
}

// Cards on the public Testimonials page
export const cardSlots: TestimonialSlot[] = [
  { key: 'fundera', label: 'Fundera — logo', kind: 'logo', shape: 'rect', group: 'card' },
  { key: 'fundera', label: 'Meredith Wood — photo', kind: 'avatar', shape: 'circle', group: 'card' },
  { key: 'amc', label: 'AMC — logo', kind: 'logo', shape: 'rect', group: 'card' },
  { key: 'mtv', label: 'MTV — logo', kind: 'logo', shape: 'rect', group: 'card' },
  { key: 'mtv', label: 'Michael Klein — photo', kind: 'avatar', shape: 'circle', group: 'card' },
  { key: 'webmd', label: 'WebMD Health Services — logo', kind: 'logo', shape: 'rect', group: 'card' },
  { key: 'webmd', label: 'Jennie Overton — photo', kind: 'avatar', shape: 'circle', group: 'card' },
  { key: 'thomson-reuters', label: 'Thomson Reuters — logo', kind: 'logo', shape: 'rect', group: 'card' },
  { key: 'thomson-reuters', label: 'Ulli Muenker — photo', kind: 'avatar', shape: 'circle', group: 'card' },
  { key: 'diabetessisters', label: 'DiabetesSisters — logo', kind: 'logo', shape: 'rect', group: 'card' },
];

// Optional client-grid carousel slide replacements
export const carouselSlots: TestimonialSlot[] = Array.from({ length: 7 }, (_, i) => ({
  key: `clients-${i + 1}`,
  label: `Clients carousel slide ${i + 1}`,
  kind: 'logo',
  shape: 'rect',
  group: 'carousel',
}));

export const allSlots: TestimonialSlot[] = [...cardSlots, ...carouselSlots];