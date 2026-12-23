/**
 * useEintragErfassenFlow — the plumbing of the flow « Eintrag erfassen », generated from the plan.
 *
 * Writes `eintraege`: asks `titel`, `datum`, `kategorie`, `beschreibung`, `kontakt_vorname`, `kontakt_nachname`, `kontakt_email`; sets `status` itself.
 * The hook OWNS: the form(s) with exactly these fields and the plan's required
 * ingredients, one record search per picked field (columns and filter from
 * the plan), and the submit plan with its fixed and derived values. A page
 * that only calls `flow.submit.run()` cannot write a field the plan does not
 * know — there is no way to spell it.
 *
 * YOU decide what a person notices, through the options:
 *   steps     which wizard step asks which field (default: one step per pick,
 *             then one for the typed fields, then "Prüfen" = step 2)
 *   items     how a search hit is displayed per pick (title, subtitle, status …)
 *   initial   prefills for typed fields
 *   messages  the sentence for an empty required field, per field
 *
 *   const flow = useEintragErfassenFlow({
 *     steps: { titel: 1, datum: 1, kategorie: 1, beschreibung: 1, kontakt_vorname: 1, kontakt_nachname: 1, kontakt_email: 1 },
 *   });
 *   <IntentWizardShell forms={flow.forms} draftKey={flow.draftKey} …>
 *     <Bound form={flow.forms.eintraege} name="titel" />
 *     <Bound form={flow.forms.eintraege} name="datum" />
 *     <Bound form={flow.forms.eintraege} name="kategorie" />
 *     <Bound form={flow.forms.eintraege} name="beschreibung" />
 *     <Bound form={flow.forms.eintraege} name="kontakt_vorname" />
 *     <Bound form={flow.forms.eintraege} name="kontakt_nachname" />
 *     <Bound form={flow.forms.eintraege} name="kontakt_email" />
 *     <StepNav onNext={() => flow.validateStep(n)} />
 *     {!flow.submit.done && <SummaryStep forms={flow.formList} submit={flow.submit} variants={flow.actions} />}
 *     {flow.submit.result && <SuccessStep result={flow.submit.result} forms={flow.formList} submit={flow.submit} />}
 *   </IntentWizardShell>
 */
import { replaceRoute, routeHash } from '@/lib/host';
import { useEffect, useRef, useState } from 'react';
import { readJourneyExtra, writeJourneyExtra } from '@/lib/journey/draft';
import { DOOR_PARENTS, nounOne } from '@/config/plan';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import {
  useStepForm, useJourneySubmit, useRecordSearch,
  fieldText, fieldLookup, fieldLookups, fieldNumber, fieldDate, fieldRef,
  todayIso, nowIso, isEmptyValue, policyFixedValue, withPickPolicy, usePolicyVersion,  type StepForm, type JourneyRecord, type RefContext, type SelectItemLike, type FormValues, type PlanStep, type PlanContext, type SummaryItem,} from '@/lib/journey';
import { servicePort } from '@/services/journeyPort';
import { readOnly } from '@/lib/journey/port';
import { labelOf, optionsOf, type EntityKey } from '@/lib/journey/rules';
import { entityLabel } from '@/lib/journey/rules';

export type EintragErfassenFieldKey = 'beschreibung' | 'datum' | 'kategorie' | 'kontakt_email' | 'kontakt_nachname' | 'kontakt_vorname' | 'titel';

export interface EintragErfassenForms {
  eintraege: StepForm<'eintraege'>;
}

// Alias so the option generics stay readable.
type Key = EintragErfassenFieldKey;

export interface EintragErfassenFlowOptions {
  /** field → wizard step that asks it; drives „Ändern“ links and answer chips. */
  steps?: Partial<Record<Key, number>>;
  initial?: Partial<Record<Key, unknown>>;
  messages?: Partial<Record<Key, string>>;
  /** The plan's checks BEFORE the write (custom-block spec, step 2: they had no way into the send — the page may
   *  not call useJourneySubmit next to its hook): fresh reads, the sentence that refuses, or null. */
  check?: (ctx: PlanContext) => Promise<string | null | undefined> | string | null | undefined;
}

const DEFAULT_STEPS: Record<string, number> = {"beschreibung": 1, "datum": 1, "kategorie": 1, "kontakt_email": 1, "kontakt_nachname": 1, "kontakt_vorname": 1, "titel": 1};
/** The door a page of this flow reads through — one stable object, no write on it. */
const flowReadPort = readOnly(servicePort);

export const EINTRAGERFASSEN_REVIEW_STEP = 2;
// a label of the plan in the page's language
function labelIn(m: Record<string, string>): string {
  const l = (typeof document !== 'undefined' ? document.documentElement.lang : '') || 'de';
  return m[l.slice(0, 2)] ?? m.de ?? Object.values(m)[0] ?? '';
}
// the ways this flow may END (plan: success.actions) — the review shows one
// button per entry, the chosen one sets these values on the primary record
const ACTION_SETS: Record<string, FormValues> = { 'anlegen': {"status": "offen"}, 'anlegen-und-starten': {"status": "in_bearbeitung"} };

// local calendar day — the ISO-string of a Date is UTC and flips the date in the evening (J-7)
function isoDaysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Returns T, not Partial<T>: a Record's index signature is already "maybe
// absent", and Partial<Record<string, string>> does not assign to the
// Record<string, string> useStepForm wants (tsc, live 23.09.2026 — eight
// errors, one per hook, caught only in the sandbox build).
function only<T extends Record<string, unknown>>(obj: T | undefined, keys: string[]): T | undefined {
  if (!obj) return undefined;
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out as T;
}

function hasValues(form: StepForm): boolean {
  return form.keys.some(k => !isEmptyValue(form.values[k]));
}

export function useEintragErfassenFlow(options: EintragErfassenFlowOptions = {}) {
  const steps = { ...DEFAULT_STEPS, ...(options.steps ?? {}) } as Record<string, number>;
  const variantRef = useRef<string | null>(null);   // the end action the person chose (PV-14)
  const eintraege = useStepForm('eintraege', {
    fields: ["titel", "datum", "kategorie", "beschreibung", "kontakt_vorname", "kontakt_nachname", "kontakt_email"],
    steps: only(steps, ["titel", "datum", "kategorie", "beschreibung", "kontakt_vorname", "kontakt_nachname", "kontakt_email"]) as Record<string, number>,
    initial: only(options.initial as FormValues | undefined, ["titel", "datum", "kategorie", "beschreibung", "kontakt_vorname", "kontakt_nachname", "kontakt_email"]),
    messages: only(options.messages as Record<string, string> | undefined, ["titel", "datum", "kategorie", "beschreibung", "kontakt_vorname", "kontakt_nachname", "kontakt_email"]),
  });
  const forms: EintragErfassenForms = { eintraege };
  // the editor of a list is not a record of its own: the review and the success
  // page read the entries (PlanStep.review), never the half-filled editor
  const formList: StepForm[] = [eintraege];
  // The owner's rules after the build (intent-policies.json): a fixed value
  // for a field this flow sets itself, a narrower or wider pick — read at
  // render time, so a change works on the running application.
  usePolicyVersion();
  const searches = {
  };
  // Whether a pick offers „Neu anlegen“ is the plan's call: off for the record
  // this flow changes, for multi picks, for a catalogue entity and for an
  // entity with its own flow. The page spreads `.select` and writes no `create=`.
  // a fixed value the flow sets itself, as a review row with the link that changes it
  const setting = (entity: EntityKey, field: string, value: unknown): SummaryItem => ({
    key: `setting:${entity}.${field}`, label: labelOf(entity, field),
    value: optionsOf(entity, field).find(o => o.key === String(value))?.label ?? String(value ?? ''),
    href: `#/verwaltung/anwendung?line=intent:eintrag-erfassen:write:${entity}.${field}`,
  });
  const picks = {
  };

  const plan: PlanStep[] = [
    {
      key: 'eintraege', entity: 'eintraege', form: eintraege, label: nounOne('eintraege', entityLabel('eintraege')), primary: true,
      values: (): FormValues => ({
        status: policyFixedValue('eintraege', 'status') ?? "offen",
        ...(variantRef.current ? ACTION_SETS[variantRef.current] ?? {} : {}),
      }),

      // the review shows what this step sets itself — changeable on „Deine Anwendung“, not here
      settings: () => [setting('eintraege', 'status', policyFixedValue('eintraege', 'status') ?? "offen")],

      // the planner's assumptions that first act here — shown once with „Passt“ / „ändern“
      notices: () => [{"assumed": "Offen", "id": "startstatus-neuer-eintrag", "question": "Mit welchem Status starten neue Eintr\u00e4ge?"}],
    },
  ];

  const submit = useJourneySubmit(servicePort, plan, { draftKey: 'eintrag-erfassen', ...(options.check ? { check: options.check } : {}), onSuccess: (r) => {
    // EF-51: a created or changed parent record keeps its pair of doors in step (made, closed, reopened)
    for (const [k, rec] of Object.entries(r.records)) {
      const ent = plan.find(s => s.key === k)?.entity;
      if (ent && Object.values(DOOR_PARENTS).some(d => d.entity === ent)) void syncDoorsAfterWrite(ent, rec.id, rec.fields);
    }
  } });

  // A typed field the plan prefills from the picked record (`user:from_pick`),
  // still the person's to change: filled once, only while empty (PV-12)
  const prefillFrom = (pickKey: string, rec: JourneyRecord) => {
    void pickKey; void rec;
  };

  // Opened with `?<field>=<value>` for a field this flow asks — a dashboard
  // link that pre-picks the event, a form that hands the question on (J-2):
  // a typed field takes the value while it is empty (a draft wins), a pick
  // loads the record, takes it into the pick and selects it WITH its name.
  // `initial` with a bare record id gets its name the same way.
  const [linkedParams] = useState(() => new URLSearchParams(routeHash().split('?')[1] ?? ''));
  useEffect(() => {
    let on = true;
    const coerce = (form: StepForm, key: string, raw: string): unknown => {
      const kind = form.rules[key]?.kind;
      if (kind === 'number') { const n = Number(raw); return Number.isFinite(n) ? n : raw; }
      if (kind === 'bool') return raw === 'true' || raw === '1' || raw === 'ja';
      return raw;
    };
    { const v = linkedParams.get('titel'); if (v !== null && isEmptyValue(eintraege.get('titel'))) (eintraege.set as (k: string, v: unknown) => void)('titel', coerce(eintraege, 'titel', v)); }
    { const v = linkedParams.get('datum'); if (v !== null && isEmptyValue(eintraege.get('datum'))) (eintraege.set as (k: string, v: unknown) => void)('datum', coerce(eintraege, 'datum', v)); }
    { const v = linkedParams.get('kategorie'); if (v !== null && isEmptyValue(eintraege.get('kategorie'))) (eintraege.set as (k: string, v: unknown) => void)('kategorie', coerce(eintraege, 'kategorie', v)); }
    { const v = linkedParams.get('beschreibung'); if (v !== null && isEmptyValue(eintraege.get('beschreibung'))) (eintraege.set as (k: string, v: unknown) => void)('beschreibung', coerce(eintraege, 'beschreibung', v)); }
    { const v = linkedParams.get('kontakt_vorname'); if (v !== null && isEmptyValue(eintraege.get('kontakt_vorname'))) (eintraege.set as (k: string, v: unknown) => void)('kontakt_vorname', coerce(eintraege, 'kontakt_vorname', v)); }
    { const v = linkedParams.get('kontakt_nachname'); if (v !== null && isEmptyValue(eintraege.get('kontakt_nachname'))) (eintraege.set as (k: string, v: unknown) => void)('kontakt_nachname', coerce(eintraege, 'kontakt_nachname', v)); }
    { const v = linkedParams.get('kontakt_email'); if (v !== null && isEmptyValue(eintraege.get('kontakt_email'))) (eintraege.set as (k: string, v: unknown) => void)('kontakt_email', coerce(eintraege, 'kontakt_email', v)); }
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, []);

  /** Props for a single-record pick step: {...flow.picks.x.select} {...flow.pick('x')} */
  const pick = (field: EintragErfassenFieldKey) => {
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined; recordOf?(id: string): JourneyRecord | undefined }>)[field];
    return {
      selectedId: (typeof owner.get(field) === 'string' ? (owner.get(field) as string) : null) || null,
      // `field as never` collapsed the conditional SetArgs<E, never> to never and
      // no argument was assignable any more (tsc, live 23.09.2026); widen `set`
      // itself instead — the label stays a required third argument.
      onSelect: (id: string) => {
        (owner.set as (k: string, v: unknown, l?: string) => void)(field, id, search?.labelOf(id));
        const rec = search?.recordOf?.(id);
        if (rec) prefillFrom(field, rec);
      },
    };
  };
  /** Props for a multi-record pick step: {...flow.picks.x.select} {...flow.pickMany('x')} */
  const pickMany = (field: EintragErfassenFieldKey) => {
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined }>)[field];
    return owner.records(field, id => search?.labelOf(id));
  };
  /** Validate every field the wizard asks in step `n` — for StepNav.onNext. */
  const validateStep = (n: number): boolean =>
    formList.every(f => f.validate(f.keys.filter(k => steps[k] === n)));
  const reset = () => { submit.reset(); formList.forEach(f => f.reset()); };

  /** The ways this flow may end — spread as `variants={flow.actions}` onto <SummaryStep> (PV-14). */
  const flowActions = [
    { id: 'anlegen', label: labelIn({"de": "Anlegen", "en": "Create"}), confirm: () => { variantRef.current = 'anlegen'; return submit.run(); } },
    { id: 'anlegen-und-starten', label: labelIn({"de": "Anlegen und in Bearbeitung setzen", "en": "Create and start"}), confirm: () => { variantRef.current = 'anlegen-und-starten'; return submit.run(); } },
  ];
  return {
    slug: 'eintrag-erfassen' as const,
    draftKey: 'eintrag-erfassen' as const,    actions: flowActions,    entity: 'eintraege' as const,
    form: eintraege,
    forms, formList, picks, submit, steps,    reviewStep: EINTRAGERFASSEN_REVIEW_STEP,
    pick, pickMany, validateStep, reset,    // the door the hook reads through — for what it does not own: availability
    // (useOccupancy(flow.port, …)), a count (useRecordCount(flow.port, …)). A page
    // importing servicePort next to the hook fails gate 3 (fewo 05.10.2026: the
    // gate taught useOccupancy(servicePort, …) and forbade servicePort at once)
    // READ ONLY (list, count, get): the hook's submit plan is the one way this flow
    // writes — `flow.port.create` / `.update` do not exist, in the type or at runtime.
    port: flowReadPort,
  };
}

export type EintragErfassenFlow = ReturnType<typeof useEintragErfassenFlow>;
