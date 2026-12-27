// Selected actions as of their cited dates. The question is editorial guidance,
// separate from the named party's source-backed record.
export const additionalEvents = [
  {
    event_id: 'cand-4-25-cv-03477-199', review_status: 'verified',
    date: '2026-05-04', topic: 'Subscription billing',
    question: 'Can you show how a customer agrees to recurring charges and cancels Uber One?',
    parties: [{
      entity_id: 'uber', entity: 'Uber Technologies, Inc.',
      actor_scope: 'parent', actor_role: 'defendant',
      effective_from: '2026-05-04', effective_to: '2026-05-04',
      review_status: 'verified', disposition: 'allegation',
      status: 'Second amended complaint filed',
      summary: 'The FTC and state attorneys general named Uber Technologies in a complaint alleging that customers faced unauthorized Uber One charges and obstacles to cancellation. These claims are allegations.',
      reference: 'FTC v. Uber · 4:25-cv-03477-JST · document 199, pp. 1–3',
      primary_source_url: 'https://www.ftc.gov/system/files/ftc_gov/pdf/Uber-SecondAmendedComplaintwithRedactions.pdf#page=3',
      source: 'Federal Trade Commission', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'cand-3-25-cv-00348-74', review_status: 'verified',
    date: '2026-03-13', topic: 'Housing access',
    question: 'How do you handle a listing that excludes families with children?',
    parties: [{
      entity_id: 'airbnb', entity: 'Airbnb, Inc.',
      actor_scope: 'parent', actor_role: 'defendant',
      effective_from: '2026-03-13', effective_to: '2026-03-13',
      review_status: 'verified', disposition: 'allegation',
      status: 'Amended complaint filed',
      summary: 'The Justice Department alleged that Airbnb enabled discrimination against families by letting hosts label rentals unsuitable for children or infants. The filing does not establish liability.',
      reference: 'United States v. Airbnb · 3:25-cv-00348-EMC · document 74',
      primary_source_url: 'https://www.justice.gov/crt/case/united-states-v-airbnb-nd-cal',
      source: 'U.S. Department of Justice, Civil Rights Division', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'nyc-dcwp-032-25-starbucks', review_status: 'verified',
    date: '2025-12-01', topic: 'Predictable shifts',
    question: 'How do New York City employees see available shifts before new staff are hired?',
    parties: [{
      entity_id: 'starbucks', entity: 'Starbucks Corporation',
      actor_scope: 'parent', actor_role: 'settling_party',
      effective_from: '2025-12-01', effective_to: '2025-12-01',
      review_status: 'verified', disposition: 'settlement',
      status: 'New York City settlement announced',
      summary: 'New York City announced a settlement with Starbucks over scheduling practices, including cuts to working hours and missed opportunities to pick up shifts. The agreement provides restitution for eligible hourly workers in the city.',
      reference: 'NYC DCWP · 032-25 · Fair Workweek settlement',
      primary_source_url: 'https://www.nyc.gov/site/dca/news/032-25/mayor-adams-dcwp-38-million-settlement-starbucks-largest-worker-protection',
      source: 'NYC Department of Consumer and Worker Protection', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'ftc-9428-dismissal', review_status: 'verified',
    date: '2024-12-27', topic: 'Supermarket ownership',
    question: 'Which legal entity owns the stores covered by this agreement today?',
    parties: [{
      entity_id: 'kroger', entity: 'The Kroger Company',
      actor_scope: 'parent', actor_role: 'respondent',
      effective_from: '2024-12-27', effective_to: '2024-12-27',
      review_status: 'verified', disposition: 'dismissed',
      status: 'Merger complaint dismissed without prejudice',
      summary: 'After Kroger and Albertsons reported abandoning their proposed deal, the FTC dismissed its administrative complaint without prejudice. The proposed acquisition did not establish shared ownership.',
      reference: 'FTC docket 9428 · order dismissing complaint',
      primary_source_url: 'https://www.ftc.gov/system/files/ftc_gov/pdf/d09428_commission_order_dismissing_complaint.pdf',
      source: 'Federal Trade Commission', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'doj-meta-housing-monitor-5-update', review_status: 'verified',
    date: '2024-12-19', topic: 'Housing ad delivery',
    question: 'What recent testing shows who actually receives our housing ads?',
    parties: [{
      entity_id: 'meta', entity: 'Meta Platforms, Inc.',
      actor_scope: 'parent', actor_role: 'settling_party',
      effective_from: '2024-12-19', effective_to: '2024-12-19',
      review_status: 'verified', disposition: 'settlement',
      status: 'Independent monitoring report updated',
      summary: 'Under a 2022 housing discrimination settlement, Meta replaced an ad tool and developed a system to reduce disparities in who sees housing ads. The independent reviewer updated its fifth report on that system.',
      reference: 'United States v. Meta Platforms · VRS verification report 5, December update',
      primary_source_url: 'https://www.justice.gov/crt/case/united-states-v-meta-platforms-inc-fka-facebook-inc-sdny',
      source: 'U.S. Department of Justice, Civil Rights Division', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'nhtsa-ford-2024-11-14', review_status: 'verified',
    date: '2024-11-14', topic: 'Vehicle recall reporting',
    question: 'How will you alert us to recalls and confirm repairs for each vehicle in our fleet?',
    parties: [{
      entity_id: 'ford', entity: 'Ford Motor Company',
      actor_scope: 'parent', actor_role: 'respondent',
      effective_from: '2024-11-14', effective_to: '2024-11-14',
      review_status: 'verified', disposition: 'settlement',
      status: 'Federal consent order announced',
      summary: 'NHTSA found delays in a rearview camera recall and gaps in Ford’s reporting. The consent order required independent oversight and improvements to how Ford tracks vehicle components.',
      reference: 'NHTSA · Ford consent order · November 14, 2024',
      primary_source_url: 'https://www.nhtsa.gov/press-releases/ford-consent-order-165-million-civil-penalty',
      source: 'National Highway Traffic Safety Administration', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'osha-24-1174-nat', review_status: 'verified',
    date: '2024-07-11', topic: 'Store worker safety',
    question: 'Can you share recent store inspection results for blocked exits and unsafe storage?',
    parties: [{
      entity_id: 'dollar-general', entity: 'Dollar General Corporation',
      actor_scope: 'parent', actor_role: 'settling_party',
      effective_from: '2024-07-11', effective_to: '2024-07-11',
      review_status: 'verified', disposition: 'settlement',
      status: 'Workplace safety settlement announced',
      summary: 'OSHA announced a settlement with Dollar General and its retail subsidiaries. It called for better inventory controls to keep exits clear, safer storage and training for managers and staff.',
      reference: 'OSHA release 24-1174-NAT · corporate safety agreement',
      primary_source_url: 'https://www.osha.gov/news/newsreleases/osha-national-news-release/20240711-0',
      source: 'Occupational Safety and Health Administration', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'cpsc-24-189', review_status: 'verified',
    date: '2024-04-05', topic: 'Detergent packaging',
    question: 'Can you confirm the lot codes on these bags are outside recall 24-189?',
    parties: [{
      entity_id: 'procter-and-gamble', entity: 'The Procter & Gamble Company',
      actor_scope: 'parent', actor_role: 'recalling_firm',
      effective_from: '2024-04-05', effective_to: '2024-04-05',
      review_status: 'verified', disposition: 'recall',
      status: 'Selected laundry packet bags recalled',
      summary: 'Procter & Gamble recalled specific lots of Tide, Gain, Ace and Ariel detergent packet bags because the outer bag could split near the zipper. The notice identifies the affected products and how to check a lot code.',
      reference: 'CPSC recall 24-189 · laundry detergent packet bags',
      primary_source_url: 'https://www.cpsc.gov/Recalls/2024/Procter-Gamble-Recalls-8-2-Million-Defective-Bags-of-Tide-Gain-Ace-and-Ariel-Laundry-Detergent-Packets-Distributed-in-US-Due-to-Risk-of-Serious-Injury',
      source: 'U.S. Consumer Product Safety Commission', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'cpsc-23-783', review_status: 'verified',
    date: '2023-08-17', topic: 'Power bank fire risk',
    question: 'Have you checked inventory and prior shipments for power bank model PWB1071?',
    parties: [{
      entity_id: 'costco', entity: 'Costco Wholesale Corporation',
      actor_scope: 'parent', actor_role: 'recalling_firm',
      effective_from: '2023-08-17', effective_to: '2023-08-17',
      review_status: 'verified', disposition: 'recall',
      status: 'Retailer announced a battery recall',
      summary: 'Costco recalled Ubio Labs power banks marked PWB1071 following reports of fires. The CPSC lists Costco as the retailer and describes a refund through Costco.',
      reference: 'CPSC recall 23-783 · Costco items 1314518 and 1265470',
      primary_source_url: 'https://www.cpsc.gov/Recalls/2023/Costco-Recalls-Ubio-Labs-Power-Banks-Due-to-Fire-Hazard-Caught-Fire-on-Commercial-Flight-Recall-Alert',
      source: 'U.S. Consumer Product Safety Commission', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'wdwa-2-23-cv-00836-19', review_status: 'verified',
    date: '2023-06-09', topic: 'Children’s privacy on Xbox',
    question: 'What parental permission and data deletion controls apply to child accounts?',
    parties: [{
      entity_id: 'microsoft', entity: 'Microsoft Corporation',
      actor_scope: 'parent', actor_role: 'defendant',
      effective_from: '2023-06-09', effective_to: '2023-06-09',
      review_status: 'verified', disposition: 'settlement',
      status: 'Stipulated order entered',
      summary: 'In the Xbox privacy case, the court ordered Microsoft to obtain verifiable parental consent where required and to limit how long it keeps children’s personal information.',
      reference: 'United States v. Microsoft · 2:23-cv-00836-RAJ · document 19, p. 10',
      primary_source_url: 'https://www.ftc.gov/system/files/ftc_gov/pdf/ordered_entered_6.09.2023.pdf#page=10',
      source: 'U.S. District Court for the Western District of Washington', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'epa-sdwa-hq-2023-0001-eo', review_status: 'verified',
    date: '2022-11-03', topic: 'Drinking water near Cordova, Illinois',
    question: 'Which facilities make the goods we buy, and can you provide their latest PFAS monitoring reports?',
    parties: [{
      entity_id: '3m', entity: '3M Company',
      actor_scope: 'parent', actor_role: 'respondent',
      effective_from: '2022-11-03', effective_to: '2022-11-03',
      review_status: 'verified', disposition: 'settlement',
      status: 'EPA consent order on PFAS',
      summary: '3M agreed to test drinking water near its Cordova facility and provide treatment under the EPA order. The order concerns this location and does not identify individual consumer products.',
      reference: 'EPA docket SDWA-HQ-2023-0001-EO · Cordova consent order',
      primary_source_url: 'https://www.epa.gov/system/files/documents/2022-11/Final.signed.AOC%20SDWA%201431.3M%20Cordova%20IL.Nov_.%2003%202022_1.pdf',
      source: 'U.S. Environmental Protection Agency', checked: '2026-12-27'
    }]
  },
  {
    event_id: 'nyc-dcwp-chipotle-2022-08-09', review_status: 'verified',
    date: '2022-08-09', topic: 'Scheduling and sick leave',
    question: 'How can hourly employees challenge a schedule change or report a missed sick day?',
    parties: [{
      entity_id: 'chipotle', entity: 'Chipotle Mexican Grill, Inc.',
      actor_scope: 'parent', actor_role: 'settling_party',
      effective_from: '2022-08-09', effective_to: '2022-08-09',
      review_status: 'verified', disposition: 'settlement',
      status: 'New York City worker settlement announced',
      summary: 'New York City reached a settlement with Chipotle covering predictable shifts and paid sick leave. The agreement provided for compensation to eligible hourly workers at city locations.',
      reference: 'NYC DCWP · Chipotle settlement announcement · August 9, 2022',
      primary_source_url: 'https://www.nyc.gov/mayors-office/news/2022/08/mayor-adams-department-consumer-worker-protection-settlement-chipotle-mexican',
      source: 'NYC Department of Consumer and Worker Protection', checked: '2026-12-27'
    }]
  }
];
