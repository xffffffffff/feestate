'use client';

import { longDate, type Intake, type LeaseTiming, type LocalCoverage, type Location, type Ruleset } from '@/engine';
import { Choices, MoneyInput, YesNo } from '@/components/ui/bits';

/** Property and lease questions. Shared by the single checker and the portfolio workspace. */
export function IntakeForm({
  rs,
  intake,
  onChange,
  idPrefix = 'intake',
}: {
  rs: Ruleset;
  intake: Intake;
  onChange: (patch: Partial<Intake>) => void;
  idPrefix?: string;
}) {
  const eff = longDate(rs.meta.statute.effectiveDate);
  const local = intake.location === 'chicago' || intake.location === 'cook';
  const layer = local && intake.location ? rs.local?.layers[intake.location] : undefined;
  return (
    <>
      <Choices<Location>
        name={`${idPrefix}-location`}
        legend="Where is the property?"
        value={intake.location}
        // The coverage answer is about one ordinance: a new location asks it again.
        onChange={(location) => onChange(location === intake.location ? { location } : { location, localCoverage: null })}
        options={[
          { value: 'chicago', label: 'Chicago' },
          { value: 'cook', label: 'Cook County, outside Chicago' },
          { value: 'other_il', label: 'Elsewhere in Illinois' },
        ]}
      />
      {local ? (
        <>
          <div className="panel warn">
            <strong>
              {intake.localCoverage === 'excluded'
                ? 'Local fee limits not applied: you said this residence is excluded'
                : intake.localCoverage === 'own_ordinance'
                  ? 'County ordinance not applied: you said the town has its own ordinance'
                  : intake.localCoverage === 'covered'
                  ? 'Local rules apply on top of the state law'
                  : 'Local limits are checked as if the ordinance covers this unit'}
            </strong>
            {intake.location === 'chicago'
              ? 'Chicago’s RLTO has its own rules on late fees, deposits and other charges.'
              : 'The Cook County RTLO has its own rules on late fees, deposits and move-in fees. Some towns in the county have their own ordinances instead, which this tool does not check.'}{' '}
            Being in the area does not by itself mean the ordinance covers the unit. {layer?.exclusion}{' '}
            This tool checks the main local fee limits it knows about and says so on each result. It
            does not replace reading the ordinance.
          </div>
          <Choices<LocalCoverage | 'unsure'>
            name={`${idPrefix}-coverage`}
            legend={`Does ${layer?.shortName ?? 'the local ordinance'} cover this unit?`}
            value={intake.localCoverage === undefined || intake.localCoverage === null ? 'unsure' : intake.localCoverage}
            onChange={(v) => onChange({ localCoverage: v === 'unsure' ? null : v })}
            options={[
              { value: 'unsure', label: 'Not sure — check as if it does (the cautious course)' },
              { value: 'covered', label: 'Yes, it covers this unit' },
              // Two different answers (Illinois attorney, 2026-11-19): an excluded residence keeps some
              // duties under the ordinance; a town with its own ordinance has rules not checked here.
              {
                value: 'excluded',
                label:
                  intake.location === 'cook'
                    ? 'No — this residence qualifies for an exclusion under § 42-102(a)'
                    : 'No — this unit is excluded under § 5-12-020',
              },
              ...(intake.location === 'cook'
                ? [{ value: 'own_ordinance' as const, label: 'No — this town has its own qualifying ordinance (§ 42-101(d))' }]
                : []),
            ]}
          />
          <div className="field" style={{ maxWidth: 320, marginBottom: 22 }}>
            <label htmlFor={`${idPrefix}-rent`}>Monthly rent</label>
            <MoneyInput id={`${idPrefix}-rent`} value={intake.monthlyRent} onChange={(monthlyRent) => onChange({ monthlyRent })} />
            <p className="hint">Used only to work out local late-fee and deposit limits. Optional.</p>
          </div>
        </>
      ) : null}

      <YesNo
        name={`${idPrefix}-owner`}
        legend="Does the owner live in the building?"
        value={intake.ownerOccupied}
        onChange={(ownerOccupied) => onChange({ ownerOccupied })}
      />
      {/* The exemption needs both conditions: if the owner does not live there, the unit count
          cannot change the answer, so it is not asked. */}
      {intake.ownerOccupied !== false ? (
        <YesNo
          name={`${idPrefix}-units`}
          legend="Does the building have six or fewer units?"
          hint="Owner-occupied buildings with six or fewer units are exempt. Both conditions have to be true."
          value={intake.sixOrFewerUnits}
          onChange={(sixOrFewerUnits) => onChange({ sixOrFewerUnits })}
        />
      ) : null}

      <Choices<LeaseTiming>
        name={`${idPrefix}-timing`}
        legend="When is the lease signed?"
        value={intake.leaseTiming}
        onChange={(leaseTiming) => onChange({ leaseTiming })}
        options={[
          { value: 'after', label: `After ${eff} — a new lease, or a new agreement signed at renewal` },
          { value: 'on_effective_date', label: `On ${eff} exactly` },
          { value: 'before', label: `Before ${eff} — an existing lease` },
          { value: 'unsure', label: 'Not sure yet' },
        ]}
      />
    </>
  );
}
