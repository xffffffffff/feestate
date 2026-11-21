// Item-specific content for the ten (c)(2)-(11) pages. Plain data, no JSX.
// Drafted by Codex against the enacted text of 765 ILCS 705/35 (2026-11-17), reviewed by Claude for
// the project's legal-content rules. Sentences that are our interpretation start with "Our reading:".
// Not yet seen by the reviewing attorney: have it checked before relying on it.
// 2026-11-21: "Our reading" lines brought into line with an Illinois-licensed attorney's written
// answers (Q23): (c)(4) recovery is not automatic, (c)(5) labor is a separate question, (c)(7) and
// (c)(9) damage claims need a lawful basis and evidence, (c)(10) hold the charge until contribution
// is verified, (c)(11) renaming an in-person inspection fee is barred.
// 2026-11-20: FAQ answers expanded to 40–80 words so each stands on its own when quoted (citation,
// the leases covered, and the item's own limits, no new conclusions); checked again by Codex online.

export interface ItemDetail {
  /** What the item covers and does not, in plain English. */
  scope: string;
  /** Charges that fall under the item. */
  covered: string[];
  /** Look-alike charges outside the item, and where they belong. */
  notCovered: string[];
  /** What a landlord can do instead. */
  instead: string[];
  faq: { q: string; a: string }[];
}

export const IL_ITEM_DETAIL: Record<string, ItemDetail> = {
  "il-705-35-c-2": {
    "scope": "This item concerns a charge added to the application fee at the time of application when it is intended to duplicate tenant-screening costs or include costs unrelated to screening. It does not prohibit an application fee that covers screening; the separate limits in §35(c)(1) still apply.",
    "covered": [
      "A second credit-check charge duplicates a report already paid for by the application fee.",
      "An application administration add-on for general office overhead includes costs unrelated to screening.",
      "A file-opening fee collected with the application fee pays for work unrelated to tenant screening."
    ],
    "notCovered": [
      "An application fee that covers screening is addressed by §35(c)(1), including its $50 limit and stated third-party background-check exception.",
      "A charge for renewing an existing lease is addressed by §35(c)(3), not this application-stage item."
    ],
    "instead": [
      "Identify the screening costs covered by the application fee and assess that fee under §35(c)(1)."
    ],
    "faq": [
      {
        "q": "Can I bill separately for a credit report?",
        "a": "Section 35(c)(2) of 765 ILCS 705/35 bars an add-on imposed at the time of application if it is intended to duplicate screening costs or to include costs unrelated to screening. It applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Our reading: a separate credit-report charge falls within that rule if it meets those conditions. The application fee itself is governed by §35(c)(1)."
      },
      {
        "q": "Does calling an add-on an administration fee change the result?",
        "a": "Not by itself. Section 35(e) of 765 ILCS 705/35 bars a landlord from renaming a fee to evade the section. Our reading: calling an application-stage add-on an administration fee does not take it out of §35(c)(2) if it is imposed at application and intended to duplicate screening costs or to include unrelated costs. Section 35 covers Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units."
      }
    ]
  },
  "il-705-35-c-3": {
    "scope": "This item addresses a fee or fine for modifying or renewing a lease agreement. It states no exception based on who requested the change or how much work the change requires.",
    "covered": [
      "A lease-renewal fee charges the tenant for renewing the agreement.",
      "A re-signing charge imposed as a condition of renewal pays for the renewal process.",
      "A lease-amendment processing fee charges for modifying the agreement."
    ],
    "notCovered": [
      "Rent stated for a renewed lease is not itself a fee for renewal; Section 35 does not address the amount of rent.",
      "A charge for an in-person move-in or move-out walk-through is addressed by §35(c)(11)."
    ],
    "instead": [
      "Handle a renewal or lease amendment without imposing a separate fee or fine for that action."
    ],
    "faq": [
      {
        "q": "Can I charge when the tenant asks for the amendment?",
        "a": "Section 35(c)(3) of 765 ILCS 705/35 bars a fee or fine for modifying or renewing a lease agreement. For Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units, the text states no exception based on who requested the change or how much work it takes, so a tenant's request does not open one. Section 35 does not address the amount of rent."
      },
      {
        "q": "Does the rule cover a renewal with no other changes?",
        "a": "Yes. Section 35(c)(3) of 765 ILCS 705/35 names renewing a lease separately from modifying it, so for Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units, it bars a renewal fee even when the terms stay the same. Our reading: a re-signing or processing charge falls within it if charged for the renewal itself. Section 35(e) bars renaming a charge to evade the section."
      }
    ]
  },
  "il-705-35-c-4": {
    "scope": "This item concerns a fee or fine for an eviction notice or filing an eviction action before a court grants an eviction order. It expressly preserves the landlord's ability to recover court costs and filing fees; it does not describe the method or timing of that recovery.",
    "covered": [
      "A notice-preparation fee billed to the tenant before an eviction order charges for an eviction notice.",
      "A notice-service surcharge imposed before an eviction order charges for the notice.",
      "A separate eviction-filing penalty assessed before an eviction order charges for filing the action."
    ],
    "notCovered": [
      "Recovery of court costs and filing fees is expressly preserved by §35(c)(4). Our reading: that preserves lawful recovery through the case; it does not award those costs automatically.",
      "A late-rent fee is not an eviction-notice or filing charge; Section 35(b) addresses disclosure when that fee is non-optional."
    ],
    "instead": [
      "Keep any claimed court costs and filing fees distinct from a separate notice or filing surcharge.",
      "Our reading: Do not use the court-cost exception to impose an automatic pre-order penalty for sending a notice or filing a case."
    ],
    "faq": [
      {
        "q": "Does this paragraph bar recovery of the court filing fee?",
        "a": "No. Section 35(c)(4) of 765 ILCS 705/35 bars a fee or fine for an eviction notice, or for filing an eviction action, before a court grants an eviction order, but it says it does not limit recovery of court costs and filing fees. That rule applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. The paragraph does not say how or when those costs are recovered."
      },
      {
        "q": "When and how may I recover those costs?",
        "a": "Section 35(c)(4) of 765 ILCS 705/35 does not specify a procedure or timing for recovering court costs and filing fees. It preserves that recovery and separately bars a charge for an eviction notice or for filing an eviction action before the court grants an eviction order, for Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. FeeState does not cover the recovery procedure."
      }
    ]
  },
  "il-705-35-c-5": {
    "scope": "This item addresses a fee or fine for making an after-hours request for maintenance service. Its wording focuses on the request; it does not say that every cost associated with work performed after hours is covered by this paragraph.",
    "covered": [
      "An evening maintenance-request fee charges because the tenant submitted the request after hours.",
      "An emergency-request intake charge is imposed when a maintenance request arrives outside business hours.",
      "A weekend service-request penalty charges for the timing of the tenant's maintenance request."
    ],
    "notCovered": [
      "A trip charge for travel needed to complete maintenance or safety repairs is addressed by §35(c)(7).",
      "Our reading: A charge for the labor itself is a separate question from the request fee: check it against the lease, the other prohibitions in Section 35 and the landlord's duty to make repairs."
    ],
    "instead": [
      "Accept after-hours maintenance requests without charging the tenant for making them."
    ],
    "faq": [
      {
        "q": "Does an emergency request fall outside this item?",
        "a": "No. Section 35(c)(5) of 765 ILCS 705/35 bars a fee or fine for making a maintenance request after business hours and states no exception for an urgent request. It applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Section 35(c)(7) separately addresses travel required for necessary maintenance work or safety repairs."
      },
      {
        "q": "What if the repair happens the next morning?",
        "a": "Section 35(c)(5) of 765 ILCS 705/35 addresses the after-hours request itself and sets no condition based on whether the repair takes place that night or the next morning. It applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Our reading: a charge for the labor is a separate question, to check against the lease, the other prohibitions in Section 35 and the landlord's repair duties."
      }
    ]
  },
  "il-705-35-c-6": {
    "scope": "This item concerns charging a tenant to contact the building owner or property manager about maintenance, service, lease questions, or another matter directly related to the tenancy. It does not turn every charge connected to the property into a contact fee.",
    "covered": [
      "A fee for emailing the manager about a lease term charges for tenancy-related contact.",
      "A per-call office charge for reporting a maintenance problem charges for contacting the owner or manager.",
      "A service-ticket submission fee charges for a tenant's service request to the manager."
    ],
    "notCovered": [
      "A fee for a maintenance hotline service or a call to that hotline is specifically addressed by §35(c)(8).",
      "A charge for travel needed to complete maintenance or safety repairs is addressed by §35(c)(7), rather than by the act of contacting the manager."
    ],
    "instead": [
      "Provide a way for tenants to raise tenancy-related requests and questions without a contact fee."
    ],
    "faq": [
      {
        "q": "Does an online message count as contact?",
        "a": "Section 35(c)(6) of 765 ILCS 705/35 bars charging a tenant for contacting the building owner or property manager about maintenance, service, lease questions or other matters directly related to the tenancy, and names no channel. It applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Our reading: a portal, email or app message about such a matter counts as contact."
      },
      {
        "q": "Can I charge to answer a lease question that takes staff time?",
        "a": "Section 35(c)(6) of 765 ILCS 705/35 includes lease-related questions among the matters a tenant may not be charged for contacting the building owner or property manager about, and states no staff-time exception. It applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Our reading: staff time does not justify a fee imposed on the tenant for that contact."
      }
    ]
  },
  "il-705-35-c-7": {
    "scope": "This item addresses a fee or fine for travel required to complete needed maintenance work or safety repairs. It concerns the travel charge, whether described as a trip, mileage, or dispatch charge; it does not, by itself, classify every repair cost.",
    "covered": [
      "A technician trip fee for needed maintenance charges for travel required to complete the work.",
      "A mileage charge for a safety repair passes the required travel cost to the tenant.",
      "A dispatch fee tied to a needed repair visit charges for getting the worker to the unit."
    ],
    "notCovered": [
      "A charge for routine maintenance and upkeep of the unit is addressed by §35(c)(9), even if no travel is billed.",
      "Our reading: Parts or labor for repairing tenant-caused damage are not travel charges as such. Charge them only with a lawful basis and a record of the damage and its cost; the travel itself is not billed, under any name."
    ],
    "instead": [
      "Arrange needed maintenance and safety repairs without a separate tenant charge for the travel required to complete them."
    ],
    "faq": [
      {
        "q": "What if the contractor includes a trip fee on its invoice?",
        "a": "Section 35(c)(7) of 765 ILCS 705/35 addresses a tenant charge for travel required for necessary maintenance work or safety repairs, for Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Our reading: passing a contractor's separately identified travel charge on to the tenant falls within it, whoever first billed it; a trip, mileage or dispatch charge does so only insofar as the tenant is charged for that travel."
      },
      {
        "q": "Does this paragraph prohibit every repair charge?",
        "a": "No. Section 35(c)(7) of 765 ILCS 705/35 addresses a tenant charge for travel required to carry out necessary maintenance work or safety repairs, and sets no general rule for repair bills. Other items may reach the work: §35(c)(9) covers routine maintenance and upkeep of the unit. Our reading: parts or labor for repairing damage the tenant caused are not travel charges, but they need a lawful basis and a record of the damage."
      }
    ]
  },
  "il-705-35-c-8": {
    "scope": "This item covers a fee or fine for a maintenance hotline service or for calling that hotline about maintenance, service, lease questions, or other matters directly related to the tenancy. It reaches both access to the service and covered calls, rather than only calls that result in a repair.",
    "covered": [
      "A recurring maintenance-hotline access fee charges for the hotline service.",
      "A per-call charge for reporting a repair through the hotline charges for a covered call.",
      "A hotline charge for asking a lease-related question charges for a call named in this item."
    ],
    "notCovered": [
      "A direct call to the building owner or manager about a tenancy matter, outside a hotline, is addressed by §35(c)(6).",
      "An after-hours maintenance request made outside a hotline is addressed by §35(c)(5)."
    ],
    "instead": [
      "Make the maintenance hotline available without a tenant access fee or covered per-call fee."
    ],
    "faq": [
      {
        "q": "Can I charge for hotline access if the tenant never calls?",
        "a": "No. Section 35(c)(8) of 765 ILCS 705/35 names a fee or fine for the maintenance hotline service itself, separately from a fee for calling it, so a hotline access charge is within it even without a call. It applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units, and also covers calls about maintenance or service requests, lease questions and other matters directly related to the tenancy."
      },
      {
        "q": "Is a lease question outside the hotline rule?",
        "a": "No. Section 35(c)(8) of 765 ILCS 705/35 expressly includes lease-related questions among the matters covered when the charge is for a call to the maintenance hotline. For Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units, a hotline charge for a call about the lease is within it. Section 35(c)(6) covers a fee for contacting the building owner or property manager directly about that question."
      }
    ]
  },
  "il-705-35-c-9": {
    "scope": "This item addresses a fee or fine for the unit's routine maintenance and upkeep. It identifies ordinary ongoing care, not every possible repair or claim for damage.",
    "covered": [
      "A monthly unit-upkeep fee charges the tenant for routine care of the unit.",
      "A scheduled filter-change charge bills for ordinary recurring maintenance.",
      "A periodic preventive-maintenance fee charges for routine upkeep."
    ],
    "notCovered": [
      "A trip fee for travel needed to complete maintenance or safety repairs is addressed by §35(c)(7).",
      "Our reading: A claim for repair of specific tenant-caused damage beyond ordinary wear is not identified by §35(c)(9). It needs a lawful basis and evidence of the loss."
    ],
    "instead": [
      "Carry out routine unit upkeep without a separate tenant fee or fine for that work.",
      "Our reading: Before billing for a specific repair, identify whether the work is routine upkeep or addresses distinct tenant-caused damage."
    ],
    "faq": [
      {
        "q": "Can I collect a fixed monthly maintenance fee?",
        "a": "Section 35(c)(9) of 765 ILCS 705/35 bars a fee or fine for the unit's routine maintenance and upkeep and states no exception for a fixed monthly fee. It applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Section 35(e) also bars renaming the fee to evade the section."
      },
      {
        "q": "Does this ban every repair bill?",
        "a": "No. Section 35(c)(9) of 765 ILCS 705/35 names routine maintenance and upkeep of the unit, its ordinary ongoing care, not every repair or claim for damage. Other paragraphs may apply: §35(c)(7) addresses travel required for necessary maintenance work or safety repairs. Our reading: a claim for repairing specific damage the tenant caused, beyond ordinary wear, is not identified by §35(c)(9), but it needs evidence of the loss."
      }
    ]
  },
  "il-705-35-c-10": {
    "scope": "This item concerns a fee or fine for pest abatement or removal when the tenant in no way contributed to the infestation. The condition matters: the paragraph does not state what may be charged when the tenant did contribute.",
    "covered": [
      "An extermination charge billed to a tenant who in no way contributed to the infestation pays for pest abatement.",
      "A pest-removal invoice passed to such a tenant charges for the removal named in this item.",
      "A treatment-service fee assessed against such a tenant charges for abating the infestation."
    ],
    "notCovered": [
      "When the tenant contributed to the infestation, §35(c)(10) does not decide whether or how much may be charged.",
      "A charge for calling a maintenance hotline to report pests is addressed by §35(c)(8), rather than by the treatment itself."
    ],
    "instead": [
      "Do not charge the tenant for abatement or removal when the tenant in no way contributed to the infestation.",
      "Our reading: Until you have verified that the tenant contributed, hold the charge. Where the tenant did contribute, still check local duties and the amount.",
      "In Chicago, the landlord must provide professional pest control for bed bugs (Chicago Municipal Code § 7-28-830), and § 14X-3-308 divides the duty to eliminate other insects and rodents between owner and occupant."
    ],
    "faq": [
      {
        "q": "Does finding pests in the tenant's unit establish contribution?",
        "a": "Section 35 of 765 ILCS 705/35 does not say what evidence establishes that a tenant contributed to an infestation. Section 35(c)(10) bars a pest-abatement or removal charge when the tenant in no way contributed, for Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. The section does not say whether finding pests in the tenant's unit is sufficient evidence of contribution."
      },
      {
        "q": "Does tenant contribution automatically authorize a charge?",
        "a": "No such authorization appears in §35(c)(10) of 765 ILCS 705/35. The paragraph says when its prohibition applies, to a fee or fine for pest abatement where the tenant in no way contributed to the infestation, but it sets no rule for what may be charged when the tenant did contribute. For Illinois residential leases entered into after January 1, 2027, whether and how much may then be charged is not decided by §35(c)(10)."
      }
    ]
  },
  "il-705-35-c-11": {
    "scope": "This item addresses a fee or fine for an in-person walk-through of the unit at move-in or move-out. The in-person walk-through is the specified service; the paragraph does not name every charge associated with moving.",
    "covered": [
      "A move-in inspection appointment fee charges for an in-person walk-through of the unit.",
      "A move-out walk-through fee charges for the in-person visit named in this item.",
      "A charge for staff to accompany the tenant through the unit at move-in pays for an in-person walk-through."
    ],
    "notCovered": [
      "Our reading: A charge solely for reviewing photos remotely is outside this paragraph's in-person wording; other parts of Section 35 may still apply. Renaming an in-person inspection fee to evade the section is barred by §35(e).",
      "A general move-in charge that does not pay for an in-person walk-through is not identified by §35(c)(11); Section 35(b) addresses its disclosure if it is non-optional."
    ],
    "instead": [
      "Conduct any in-person move-in or move-out walk-through without charging the tenant for it."
    ],
    "faq": [
      {
        "q": "Can I charge if the tenant requests the walk-through?",
        "a": "Section 35(c)(11) of 765 ILCS 705/35 names a fee or fine for an in-person walk-through of the unit at move-in and move-out, and states no exception based on who requested it. It applies to Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units. Our reading: a charge solely for reviewing photos remotely is outside the paragraph's in-person wording, but renaming an in-person inspection fee is barred by §35(e)."
      },
      {
        "q": "Does this item ban every move-in fee?",
        "a": "No. Section 35(c)(11) of 765 ILCS 705/35 addresses in-person walk-throughs at move-in and move-out, and Section 35 contains no general ban on move-in fees. For Illinois residential leases entered into after January 1, 2027, except units in owner-occupied premises with six or fewer units, a non-optional move-in fee must be stated on the first page of the lease and disclosed clearly and conspicuously in the listing, or a linked page, when posted."
      }
    ]
  }
};
