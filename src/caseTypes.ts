import type { CaseType, FindingType } from './core/types';

export interface CaseKit {
  label: string;
  glyph: string;
  accent: string;
  widgetOrder: string[];
  findingOrder: FindingType[];
  checklist: string[];
}

/** caseType → {accent, glyph, widgetOrder, checklist}. Robbery is fully exercised by the demo pack. */
export const CASE_TYPES: Record<CaseType, CaseKit> = {
  robbery: {
    label: 'Robbery',
    glyph: '⌖',
    accent: '#FFB86B',
    widgetOrder: ['ClockSplit', 'LeadCard', 'GhostRecord', 'SplitLens'],
    findingOrder: ['TIME', 'LEAD', 'MISSING', 'DIFF'],
    checklist: ['Incident time across accounts', 'Suspect description', 'Vehicles and direction of travel', 'Recordings referenced vs disclosed'],
  },
  assault: {
    label: 'Assault',
    glyph: '✚',
    accent: '#FF7A85',
    widgetOrder: ['SplitLens', 'ClockSplit', 'GhostRecord', 'LeadCard'],
    findingOrder: ['DIFF', 'TIME', 'MISSING', 'LEAD'],
    checklist: ['Injury sequence', 'Who struck first, per each account', 'Medical records referenced', 'Witness positions'],
  },
  homicide: {
    label: 'Homicide',
    glyph: '⛬',
    accent: '#9EB0C4',
    widgetOrder: ['GhostRecord', 'ClockSplit', 'SplitLens', 'LeadCard'],
    findingOrder: ['MISSING', 'TIME', 'DIFF', 'LEAD'],
    checklist: ['Chain of custody', 'Forensic results vs reports', 'Time of death windows', 'Alternative suspects raised'],
  },
  dui: {
    label: 'DUI',
    glyph: '◍',
    accent: '#58D8FF',
    widgetOrder: ['ClockSplit', 'GhostRecord', 'SplitLens', 'LeadCard'],
    findingOrder: ['TIME', 'MISSING', 'DIFF', 'LEAD'],
    checklist: ['Device calibration and time logs', 'Observation period', 'Dashcam / bodycam disclosed', 'Stop justification as written'],
  },
  sexual_assault: {
    label: 'Sexual assault',
    glyph: '◈',
    accent: '#A78BFA',
    widgetOrder: ['SplitLens', 'GhostRecord', 'LeadCard', 'ClockSplit'],
    findingOrder: ['DIFF', 'MISSING', 'LEAD', 'TIME'],
    checklist: ['DNA and forensic results vs statements', 'How statements were obtained', 'Eyewitness identifications', 'Alternative suspects'],
  },
  other: {
    label: 'Other',
    glyph: '◇',
    accent: '#4F8CFF',
    widgetOrder: ['ClockSplit', 'SplitLens', 'GhostRecord', 'LeadCard'],
    findingOrder: ['TIME', 'DIFF', 'MISSING', 'LEAD'],
    checklist: ['Key times across accounts', 'Records referenced vs disclosed', 'Alternative explanations'],
  },
};
