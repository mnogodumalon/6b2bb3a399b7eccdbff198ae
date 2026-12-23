/**
 * Eintrag erledigen — 3-Schritt-Wizard.
 * Steps: 1) Offenen Eintrag auswählen → 2) Status prüfen → 3) Als erledigt markieren (Prüfen & bestätigen).
 * Reads: eintraege (nur offen / in Bearbeitung). Writes: eintraege (status = erledigt, update des gewählten Eintrags).
 * Composes: IntentWizardShell, EntitySelectStep, StatusBadge, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { StatusBadge } from '@/components/blocks/StatusBadge';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { fieldText, fieldLookup, fieldDate } from '@/lib/journey';
import { useEintragErledigenFlow } from '@/lib/journey/flows/EintragErledigen';
import { tx } from '@/i18n';

const OPEN_KEYS = ['offen', 'in_bearbeitung'];

function dateText(iso: string | null): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy');
  } catch {
    return iso;
  }
}

export default function EintragErledigenPage() {
  const [step, setStep] = useState(1);
  const flow = useEintragErledigenFlow({
    steps: { eintraege: 1 },
    where: {
      eintraege: r => OPEN_KEYS.includes(fieldLookup(r, 'status')?.key ?? ''),
    },
    items: {
      eintraege: r => {
        const kategorie = fieldLookup(r, 'kategorie')?.label;
        const datum = dateText(fieldDate(r, 'datum'));
        return {
          id: r.id,
          title: fieldText(r, 'titel'),
          subtitle: [datum, kategorie].filter(Boolean).join(' · ') || undefined,
          status: fieldLookup(r, 'status') ?? undefined,
        };
      },
    },
  });

  const { selectedId } = flow.pick('eintraege');
  const record = selectedId ? flow.picks.eintraege.recordOf(selectedId) : undefined;
  const status = record ? fieldLookup(record, 'status') : null;
  const kategorie = record ? fieldLookup(record, 'kategorie') : null;
  const datum = record ? dateText(fieldDate(record, 'datum')) : '';
  const beschreibung = record ? fieldText(record, 'beschreibung') : '';

  return (
    <IntentWizardShell
      title={tx('Eintrag erledigen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Einen offenen Eintrag auswählen und auf erledigt setzen.'),
        needs: [tx('Titel oder Nachname des Kontakts')],
      }}
    >
      <WizardStep label={tx('Eintrag')} heading={tx('Offenen Eintrag auswählen')} description={tx('Es werden nur offene und laufende Einträge angezeigt.')}>
        <EntitySelectStep
          {...flow.picks.eintraege.select}
          {...flow.pick('eintraege')}
          searchPlaceholder={tx('Titel oder Nachname suchen …')}
          emptyText={tx('Es gibt keinen offenen oder laufenden Eintrag.')}
        />
      </WizardStep>

      <WizardStep label={tx('Status prüfen')} description={tx('Ist das der richtige Eintrag? Schau dir den aktuellen Stand an.')}>
        {record ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-border bg-card p-4 space-y-3 overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="min-w-0 break-words text-lg font-semibold text-foreground">{fieldText(record, 'titel')}</p>
                {status && <StatusBadge statusKey={status.key} label={status.label} />}
              </div>
              <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
                {datum && (
                  <div>
                    <dt className="text-muted-foreground">{tx('Datum')}</dt>
                    <dd className="text-foreground">{datum}</dd>
                  </div>
                )}
                {kategorie && (
                  <div>
                    <dt className="text-muted-foreground">{tx('Kategorie')}</dt>
                    <dd className="text-foreground">{kategorie.label}</dd>
                  </div>
                )}
              </dl>
              {beschreibung && <p className="line-clamp-4 text-sm text-muted-foreground">{beschreibung}</p>}
            </div>
            <StepNav onBack={() => setStep(1)} nextStepLabel={tx('Als erledigt markieren')} />
          </div>
        ) : (
          <StepNav onBack={() => setStep(1)} nextDisabled>
            {tx('Dieser Schritt braucht die Auswahl aus Schritt 1.')}
          </StepNav>
        )}
      </WizardStep>

      <WizardStep label={tx('Erledigt')} heading={tx('Als erledigt markieren')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            confirmLabel={tx('Als erledigt markieren')}
            items={[{ key: 'neuer_status', label: tx('Neuer Status'), value: tx('Erledigt') }]}
            whatHappensNext={tx('Der Eintrag wird auf „Erledigt“ gesetzt. Alle anderen Angaben bleiben unverändert.')}
          />
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          undo={flow.undo}
          actions={{ copy: false, print: false }}
          restartLabel={tx('Weiteren Eintrag erledigen')}
          next={[
            { label: tx('Weiteren Eintrag erledigen'), onClick: () => { flow.reset(); setStep(1); } },
            { label: tx('Eintrag erfassen'), href: '#/intents/eintrag-erfassen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
