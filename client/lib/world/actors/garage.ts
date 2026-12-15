export const fleet = [
  { color: '#ffad29', name: 'Sunset Sprint', trim: 'sprint' },
  { color: '#269eaf', name: 'Reef Roadster', trim: 'roadster' },
  { color: '#f66651', name: 'Coral Rally', trim: 'rally' },
  { color: '#ffd147', name: 'Harbor Cab', trim: 'cab' },
  { color: '#714fd8', name: 'Violet Sprint', trim: 'sprint' },
  { color: '#65c38e', name: 'Palm Roadster', trim: 'roadster' },
  { color: '#3775c0', name: 'Summit Rally', trim: 'rally' },
  { color: '#ea75a7', name: 'Cherry Sprint', trim: 'sprint' },
  { color: '#fff0c4', name: 'Dune Rally', trim: 'rally' },
] as const

export function carDetails(color: string) {
  return fleet.find(spec => spec.color === color) ?? { color, name: 'Roadster', trim: 'roadster' }
}
