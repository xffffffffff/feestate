export const monitorSources = [
  { id: 'il-705-35', label: '765 ILCS 705/35 (rental fee section)', url: 'https://www.ilga.gov/Documents/legislation/ilcs/documents/076507050K35.htm', kind: 'html' },
  { id: 'il-752-20', label: '765 ILCS 752/20 (Safer Homes summary on page 1)', url: 'https://www.ilga.gov/documents/legislation/ilcs/documents/076507520K20.htm', kind: 'html' },
  { id: 'il-752-30', label: '765 ILCS 752/30 (remedy)', url: 'https://ilga.gov/documents/legislation/ilcs/documents/076507520K30.htm', kind: 'html' },
  { id: 'idhr-summary-page', label: 'IDHR Summary of Rights for Safer Homes', url: 'https://dhr.illinois.gov/compliance/real-estate-and-housing/summary-of-rights-for-safer-homes-act.html', kind: 'html' },
  {
    id: 'chicago-elms-5-12',
    label: 'Chicago City Council: Chapter 5-12 (RLTO) ordinances (eLMS)',
    url: 'https://api.chicityclerkelms.chicago.gov/matter?search=%225-12%22&top=100',
    kind: 'json',
    list: 'data',
    fields: ['recordNumber', 'type', 'title', 'status', 'subStatus', 'introductionDate', 'finalActionDate'],
    sortBy: 'recordNumber',
  },
  { id: 'cook-rtlo-guidance', label: 'Cook County RTLO guidance and FAQs', url: 'https://www.cookcountyil.gov/rtlo', kind: 'html' },
  { id: 'cook-legistar-rtlo', label: 'Cook County Board: RTLO ordinances and amendments (Legistar)', url: 'https://webapi.legistar.com/v1/cook-county/matters?$filter=(MatterTypeName%20eq%20%27Ordinance%27%20or%20MatterTypeName%20eq%20%27Ordinance%20Amendment%27)%20and%20(substringof(%27Residential%20Tenant%27,MatterTitle)%20or%20substringof(%2742-10%27,MatterTitle)%20or%20substringof(%2742-11%27,MatterTitle))&$select=MatterId,MatterFile,MatterTypeName,MatterName,MatterStatusName,MatterIntroDate,MatterAgendaDate,MatterPassedDate&$orderby=MatterId', kind: 'json' },
];
