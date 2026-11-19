'use client';

import { longDate, type Intake, type LeaseTiming, type Location, type Ruleset } from '@/engine';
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
  return (
    <>
      <Choices<Location>
        name={`${idPrefix}-location`}
        legend="Where is the property?"
        value={intake.location}
        onChange={(location) => onChange({ location })}
        options={[
          { value: 'chicago', label: 'Chicago' },
          { value: 'cook', label: 'Cook County, outside Chicago' },
          { value: 'other_il', label: 'Elsewhere in Illinois' },
        ]}
      />
      {local ? (
        <>
          <div className="panel warn">
            <strong>Local rules apply on top of the state law</strong>
            {intake.location === 'chicago'
              ? 'Chicago’s RLTO has its own rules on late fees, deposits and other charges.'
              : 'The Cook County RTLO has its own rules on late fees, deposits and move-in fees. Evanston and Mount Prospect have their own ordinances, which this tool does not check.'}{' '}
            This tool checks the main local fee limits it knows about and says so on each result. It
            does not replace reading the ordinance.
          </div>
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
