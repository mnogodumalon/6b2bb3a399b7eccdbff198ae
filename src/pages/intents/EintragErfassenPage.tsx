/**
 * Eintrag erfassen — 3-Schritt-Wizard.
 * Steps: 1) Titel, Datum und Kategorie → 2) Beschreibung und Kontaktdaten → 3) Prüfen & speichern.
 * Reads: —. Writes: eintraege (Status startet auf „offen“, optional direkt „in Bearbeitung“).
 * Composes: IntentWizardShell, Bound, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { Bound } from '@/components/blocks/Bound';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { useEintragErfassenFlow } from '@/lib/journey/flows/EintragErfassen';
import { tx } from '@/i18n';

export default function EintragErfassenPage() {
  const [step, setStep] = useState(1);
  const flow = useEintragErfassenFlow({
    steps: {
      titel: 1, datum: 1, kategorie: 1,
      beschreibung: 2, kontakt_vorname: 2, kontakt_nachname: 2, kontakt_email: 2,
    },
  });

  return (
    <IntentWizardShell
      title={tx('Eintrag erfassen')}
      currentStep={step}
      onStepChange={setStep}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Lege einen neuen Eintrag mit Titel, Datum und Kategorie an.'),
        needs: [tx('Einen Titel'), tx('Optional: Datum und Kontaktdaten')],
      }}
    >
      <WizardStep label={tx('Grunddaten')} description={tx('Gib dem Eintrag einen Titel und wähle Datum und Kategorie.')}>
        <div className="space-y-4">
          <Bound form={flow.forms.eintraege} name="titel" />
          <Bound form={flow.forms.eintraege} name="datum" />
          <Bound form={flow.forms.eintraege} name="kategorie" />
          <StepNav hideBack onNext={() => flow.validateStep(1)} nextStepLabel={tx('Details')} />
        </div>
      </WizardStep>
      <WizardStep label={tx('Details')} description={tx('Ergänze eine Beschreibung und, wenn du magst, Kontaktdaten.')}>
        <div className="space-y-4">
          <Bound form={flow.forms.eintraege} name="beschreibung" rows={4} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Bound form={flow.forms.eintraege} name="kontakt_vorname" />
            <Bound form={flow.forms.eintraege} name="kontakt_nachname" />
          </div>
          <Bound form={flow.forms.eintraege} name="kontakt_email" />
          <StepNav onBack={() => setStep(1)} onNext={() => flow.validateStep(2)} nextStepLabel={tx('Prüfen')} />
        </div>
      </WizardStep>
      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            variants={flow.actions}
            items={[{ key: 'status', label: tx('Status'), value: tx('Offen') }]}
            whatHappensNext={tx('Der Eintrag erscheint sofort in deiner Liste.')}
          />
        )}
      </WizardStep>
      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          forms={flow.formList}
          submit={flow.submit}
          next={[
            { label: tx('Eintrag erledigen'), href: '#/intents/eintrag-erledigen' },
            { label: tx('Zum Dashboard'), href: '#/' },
          ]}
        />
      )}
    </IntentWizardShell>
  );
}
