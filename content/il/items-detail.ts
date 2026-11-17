// Item-specific content for the ten (c)(2)-(11) pages. Plain data, no JSX.
// Drafted by Codex against the enacted text of 765 ILCS 705/35 (2026-11-17), reviewed by Claude for
// the project's legal-content rules. Sentences that are our interpretation start with "Our reading:".
// Not yet seen by the reviewing attorney: have it checked before relying on it.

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
        "a": "A separate charge intended to duplicate screening costs covered by the application fee falls within §35(c)(2). Section 35(c)(1) separately governs the application fee and its third-party background-check exception."
      },
      {
        "q": "Does calling an add-on an administration fee change the result?",
        "a": "No. Section 35(e) says a landlord may not rename a fee to avoid the section; what the add-on pays for matters."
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
        "a": "Section 35(c)(3) gives no exception for a tenant-requested modification."
      },
      {
        "q": "Does the rule cover a renewal with no other changes?",
        "a": "Yes. The text names renewal separately from modification."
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
      "Recovery of court costs and filing fees is expressly preserved by §35(c)(4).",
      "A late-rent fee is not an eviction-notice or filing charge; Section 35(b) addresses disclosure when that fee is non-optional."
    ],
    "instead": [
      "Keep any claimed court costs and filing fees distinct from a separate notice or filing surcharge.",
      "Our reading: Do not use the court-cost exception to impose an automatic pre-order penalty for sending a notice or filing a case."
    ],
    "faq": [
      {
        "q": "Does this paragraph bar recovery of the court filing fee?",
        "a": "No. It expressly says it does not limit recovery of court costs and filing fees."
      },
      {
        "q": "When and how may I recover those costs?",
        "a": "Section 35(c)(4) does not specify a recovery procedure or timing. Its exception should be assessed separately from the ban on pre-order notice and filing fees."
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
      "Our reading: A charge solely for after-hours labor is not identified by §35(c)(5)'s request wording; other parts of Section 35 may still apply."
    ],
    "instead": [
      "Accept after-hours maintenance requests without charging the tenant for making them."
    ],
    "faq": [
      {
        "q": "Does an emergency request fall outside this item?",
        "a": "Section 35(c)(5) states no emergency exception to its ban on fees for after-hours maintenance requests."
      },
      {
        "q": "What if the repair happens the next morning?",
        "a": "The paragraph concerns when the request is made. Delaying the work does not change a fee imposed for making an after-hours request."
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
        "a": "Our reading: A message sent to the owner or manager about a listed tenancy matter is contact under §35(c)(6), regardless of the communication channel."
      },
      {
        "q": "Can I charge to answer a lease question that takes staff time?",
        "a": "The text specifically includes lease-related questions and states no staff-time exception."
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
      "Our reading: Parts or labor for repairing tenant-caused damage are not travel charges as such; Section 35 does not set a general rule for those damage costs."
    ],
    "instead": [
      "Arrange needed maintenance and safety repairs without a separate tenant charge for the travel required to complete them."
    ],
    "faq": [
      {
        "q": "What if the contractor includes a trip fee on its invoice?",
        "a": "Our reading: Passing a separately identified travel charge to the tenant for needed maintenance or a safety repair falls within this paragraph's wording."
      },
      {
        "q": "Does this paragraph prohibit every repair charge?",
        "a": "No. This paragraph addresses required travel; other listed items may address the work itself."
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
        "a": "The text separately names a fee for the hotline service, so the absence of a call does not remove that category."
      },
      {
        "q": "Is a lease question outside the hotline rule?",
        "a": "No. Lease-related questions are expressly included when the charge is for a call to the maintenance hotline."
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
      "Our reading: A claim for repair of specific tenant-caused damage beyond routine upkeep is not identified by §35(c)(9); Section 35 does not state a general rule for that claim."
    ],
    "instead": [
      "Carry out routine unit upkeep without a separate tenant fee or fine for that work.",
      "Our reading: Before billing for a specific repair, identify whether the work is routine upkeep or addresses distinct tenant-caused damage."
    ],
    "faq": [
      {
        "q": "Can I collect a fixed monthly maintenance fee?",
        "a": "A fixed amount is still within §35(c)(9) if it pays for routine maintenance and upkeep of the unit."
      },
      {
        "q": "Does this ban every repair bill?",
        "a": "No. This item names routine maintenance and upkeep. Other listed items may apply to a particular repair charge."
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
      "Our reading: Determine the facts of any claimed tenant contribution before treating a pest charge as outside this prohibition."
    ],
    "faq": [
      {
        "q": "Does finding pests in the tenant's unit establish contribution?",
        "a": "Section 35 does not say what evidence establishes contribution. Our reading: the location alone does not establish that the tenant contributed."
      },
      {
        "q": "Does tenant contribution automatically authorize a charge?",
        "a": "No such authorization appears in §35(c)(10). The paragraph states when its prohibition applies, but does not set a charging rule for other circumstances."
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
      "Our reading: A charge solely for reviewing photos remotely is outside this paragraph's in-person wording; other parts of Section 35 may still apply.",
      "A general move-in charge that does not pay for an in-person walk-through is not identified by §35(c)(11); Section 35(b) addresses its disclosure if it is non-optional."
    ],
    "instead": [
      "Conduct any in-person move-in or move-out walk-through without charging the tenant for it."
    ],
    "faq": [
      {
        "q": "Can I charge if the tenant requests the walk-through?",
        "a": "Section 35(c)(11) states no exception based on who requested the in-person walk-through."
      },
      {
        "q": "Does this item ban every move-in fee?",
        "a": "No. It names a fee for an in-person walk-through. Section 35 does not impose a general move-in fee ban."
      }
    ]
  }
};
