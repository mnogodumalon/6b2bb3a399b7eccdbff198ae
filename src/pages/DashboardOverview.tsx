import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { IconPlus, IconAlertCircle, IconChecks } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import { flowActionFor, countOf } from '@/config/plan';
import type { Eintraege } from '@/types/app';
import { LOOKUP_OPTIONS } from '@/types/app';
import { lookupKey, formatDate } from '@/lib/formatters';
import { tx, appLabel } from '@/i18n';
import { useClock, gruss } from '@/lib/polish';
import { Button } from '@/components/ui/button';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { KanbanWidget, type KanbanCard, type KanbanColumn, type KanbanTone } from '@/components/widgets/KanbanWidget';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';

function toneFor(status: string | undefined): KanbanTone {
  if (status === 'erledigt') return 'success';
  if (status === 'in_bearbeitung') return 'primary';
  return 'warning';
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { eintraege } = data;
  const clock = useClock();
  const today = format(clock, 'yyyy-MM-dd');
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  // Nächster Schritt eines Eintrags: erledigen läuft über den Ablauf (der schreibt den Status).
  const finishAction = (r: Eintraege) => {
    if (lookupKey(r.fields.status) === 'erledigt') return undefined;
    const go = flowActionFor('eintraege', 'status', r.record_id, 'erledigt');
    return go ? { label: tx('Erledigt'), onClick: go } : undefined;
  };

  const crud = useEntityCrud(data, {
    footer: (top) => {
      if (top.type !== 'eintraege') return undefined;
      const rec = top.record;
      const go = rec ? flowActionFor('eintraege', 'status', rec.record_id, 'erledigt') : null;
      if (!rec || !go || lookupKey(rec.fields.status) === 'erledigt') return undefined;
      return { label: tx('Als erledigt markieren'), onClick: go };
    },
  });

  const isOpen = (r: Eintraege) => lookupKey(r.fields.status) !== 'erledigt';
  const open = useMemo(() => eintraege.filter(isOpen), [eintraege]);
  const overdue = useMemo(
    () => open.filter(r => r.fields.datum && r.fields.datum.slice(0, 10) < today),
    [open, today],
  );
  const done = eintraege.length - open.length;
  const recent = useMemo(
    () => [...open].sort((a, b) => (b.createdat || '').localeCompare(a.createdat || '')),
    [open],
  );

  const columns: KanbanColumn[] = (LOOKUP_OPTIONS['eintraege']?.['status'] ?? []).map(o => ({ key: o.key, label: o.label }));
  const boardRecords = onlyOverdue ? overdue : eintraege;
  const cards: KanbanCard[] = boardRecords.map(r => {
    const status = lookupKey(r.fields.status) ?? columns[0]?.key ?? '';
    return {
      id: `eintraege:${r.record_id}`,
      column: status,
      title: r.fields.titel ?? tx('Ohne Titel'),
      subtitle: [r.fields.kategorie?.label, r.fields.datum ? formatDate(r.fields.datum) : null].filter(Boolean).join(' · '),
      tone: toneFor(status),
    };
  });

  const rows: ChartRow<Eintraege>[] = eintraege.map(r => ({ id: `eintraege:${r.record_id}`, data: r }));

  const openDetailById = (id: string) => {
    const r = eintraege.find(x => x.record_id === id);
    if (r) crud.eintraege.openDetail(r);
  };

  // Kontextzeile — nennt immer konkrete Einträge
  let context: string;
  if (eintraege.length === 0) {
    context = tx('Lege deinen ersten Eintrag an.');
  } else if (overdue.length > 0) {
    context = tx`${overdue[0].fields.titel ?? ''} war am ${formatDate(overdue[0].fields.datum)} fällig — ${countOf('eintraege', open.length, appLabel('eintraege'))} sind noch offen.`;
  } else if (recent.length > 0) {
    context = tx`${countOf('eintraege', open.length, appLabel('eintraege'))} offen — zuletzt angelegt: ${recent[0].fields.titel ?? ''}.`;
  } else {
    context = tx('Alles erledigt — stark!');
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        {crud.eintraege.canWrite && (
          <Button onClick={() => crud.eintraege.openCreate({ status: 'offen' })}>
            <IconPlus size={16} className="mr-1 shrink-0" />
            {tx('Neuer Eintrag')}
          </Button>
        )}
      </div>

      {eintraege.length === 0 ? (
        <div className="rounded-[27px] bg-card p-10 shadow-lg flex flex-col items-center text-center gap-3">
          <IconChecks size={48} className="text-muted-foreground" />
          <p className="text-muted-foreground">{tx('Noch keine Einträge — halte deine erste Notiz oder Aufgabe fest.')}</p>
          {crud.eintraege.canWrite && (
            <Button onClick={() => crud.eintraege.openCreate({ status: 'offen' })}>{tx('Ersten Eintrag anlegen')}</Button>
          )}
        </div>
      ) : (
        <DashboardGrid
          variant="wide"
          kpis={
            <StatStrip>
              <StatStripItem
                title={tx('Überfällig')}
                value={overdue.length}
                icon={<IconAlertCircle size={18} className="text-muted-foreground" />}
                tone={overdue.length > 0 ? 'destructive' : 'default'}
                onClick={() => setOnlyOverdue(v => !v)}
                active={onlyOverdue}
              />
              <StatStripItem
                title={tx('Erledigt')}
                value={`${done} / ${eintraege.length}`}
                icon={<IconChecks size={18} className="text-muted-foreground" />}
                tone={done === eintraege.length ? 'success' : 'default'}
              />
            </StatStrip>
          }
          primary={
            <KanbanWidget
              cards={cards}
              columns={columns}
              defaultCollapsed={['erledigt']}
              onCardClick={card => openDetailById(card.id.split(':')[1] ?? '')}
              onAddCard={crud.eintraege.canWrite ? column => crud.eintraege.openCreate({ status: column }) : undefined}
            />
          }
          aside={
            <>
              <WorkList
                title={tx('Zuletzt angelegt')}
                max={5}
                items={recent.map(r => ({
                  id: r.record_id,
                  title: r.fields.titel ?? tx('Ohne Titel'),
                  secondLine: (
                    <>
                      <span className="font-medium">{r.fields.status?.label}</span>
                      <span className="text-muted-foreground">
                        {r.fields.kategorie ? ` · ${r.fields.kategorie.label}` : ''}
                        {r.fields.datum ? ` · ${formatDate(r.fields.datum)}` : ''}
                      </span>
                    </>
                  ),
                  action: finishAction(r),
                }))}
                onItemClick={openDetailById}
                empty={{
                  text: tx('Nichts offen — alles erledigt.'),
                  action: crud.eintraege.canWrite ? { label: tx('Neuer Eintrag'), onClick: () => crud.eintraege.openCreate({ status: 'offen' }) } : undefined,
                }}
              />
              <ChartWidget<Eintraege>
                title={tx('Einträge je Kategorie')}
                rows={rows}
                dimension={{ kind: 'category', accessor: r => r.data.fields.kategorie, label: tx('Kategorie') }}
              />
            </>
          }
        />
      )}

      {crud.surfaces}
    </div>
  );
}
