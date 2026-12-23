// Auto-generated. Per-entity form-enhancements config for "Einträge".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ["titel", "datum", {"row": ["kategorie", "status"], "cols": "1fr 1fr"}, {"row": ["kontakt_vorname", "kontakt_nachname"]}, "kontakt_email", "beschreibung"],
  defaults: {
    'datum': { kind: 'today' },
    'status': { kind: 'lookup', key: 'offen', label: 'Offen' },
  },
  computed: {},
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
