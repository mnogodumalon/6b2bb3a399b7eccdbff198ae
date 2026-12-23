import type { Eintraege } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';

export interface EintraegeDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Eintraege;
}

export function EintraegeDetails({
  record,
}: EintraegeDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('eintraege', 'titel')} value={record.fields.titel} format="text" />
        <RecordField label={fieldLabel('eintraege', 'datum')} value={record.fields.datum} format="date" />
        <RecordField label={fieldLabel('eintraege', 'kategorie')} value={record.fields.kategorie} format="pill" />
        <RecordField label={fieldLabel('eintraege', 'status')} value={record.fields.status} format="pill" />
        <RecordField label={fieldLabel('eintraege', 'beschreibung')} value={record.fields.beschreibung} format="longtext" className="md:col-span-2" />
        <RecordField label={fieldLabel('eintraege', 'kontakt_vorname')} value={record.fields.kontakt_vorname} format="text" />
        <RecordField label={fieldLabel('eintraege', 'kontakt_nachname')} value={record.fields.kontakt_nachname} format="text" />
        <RecordField label={fieldLabel('eintraege', 'kontakt_email')} value={record.fields.kontakt_email} format="email" />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.EINTRAEGE} recordId={record.record_id} readOnly={!perms.canWrite('eintraege')} />
    </>
  );
}
