// Archive context only. Dates refer to the agency posting or warning letter.
// The FDA hosts the companies’ own recall announcements.
export const historicalPassages = [
  {
    slug: 'pepsico',
    actor: 'Frito-Lay, Inc.',
    date: '2025-03-27',
    source: 'FDA',
    topic: 'Tostitos recall notice',
    url: 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/frito-lay-issues-limited-recall-tostitos-cantina-traditional-yellow-corn-tortilla-chips-undeclared',
    status: 'recall',
    summary: 'Frito-Lay recalled certain 13-ounce bags of Tostitos Cantina Traditional Yellow Corn Tortilla Chips because they might contain undeclared milk.',
    locator: 'Company announcement, first paragraph and manufacturing code table',
    quote: 'could include nacho cheese tortilla chips, and therefore may contain undeclared milk.',
    limit: 'The notice covers bags with a May 20, 2025 freshness date and one of the listed manufacturing codes.',
    checked: '2026-12-28'
  },
  {
    slug: 'pepsico',
    actor: 'Frito-Lay, Inc.',
    date: '2021-02-17',
    source: 'EEOC',
    topic: 'Workplace accommodation settlement',
    url: 'https://www.eeoc.gov/newsroom/frito-lay-settles-eeoc-religious-discrimination-lawsuit',
    status: 'settlement',
    summary: 'Frito-Lay agreed to pay $50,000 and change how it handled religious accommodation requests in Florida under a three-year agreement with the EEOC.',
    locator: 'Opening paragraph and consent decree terms in paragraphs 5–6',
    quote: 'has agreed to pay $50,000 to settle a religious discrimination lawsuit',
    limit: 'The settlement concerned a Frito-Lay employee in Florida. PepsiCo regional staff were assigned to review accommodation requests.',
    checked: '2026-12-28'
  },
  {
    slug: 'pepsico',
    actor: 'Frito-Lay, Inc.',
    date: '2020-11-24',
    source: 'FDA',
    topic: 'Food label controls',
    url: 'https://www.fda.gov/inspections-compliance-enforcement-and-criminal-investigations/warning-letters/frito-lay-inc-611243-11242020',
    status: 'warning',
    summary: 'The FDA warned Frito-Lay that a packaging error at its Vancouver, Washington, plant left milk off the label of a batch of Ruffles chips.',
    locator: 'Warning letter 611243, sections 1.a and 2 on packaging and misbranding',
    quote: 'the finished product label fails to declare a major food allergen (milk).',
    limit: 'The agency described corrective plans and said it would check them during a later inspection. The letter documents conditions in 2020.',
    checked: '2026-12-28'
  },
  {
    slug: 'nestle',
    actor: 'Nestlé USA, Inc.',
    date: '2022-11-03',
    source: 'FDA',
    topic: 'Edible cookie dough recall notice',
    url: 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/nestle-usa-announces-voluntary-recall-limited-quantity-edible-chocolate-chip-cookie-dough-tubs',
    status: 'recall',
    summary: 'Nestlé USA recalled three batches of Toll House edible chocolate chip cookie dough tubs over possible pieces of plastic film.',
    locator: 'Company announcement, first two paragraphs and batch code table',
    quote: 'Edible Chocolate Chip Cookie Dough tubs from NESTLÉ® TOLL HOUSE® due to the potential presence of soft plastic film.',
    limit: 'The FDA lists this recall as complete. The affected batches were made August 1–3, 2022.',
    checked: '2026-12-28'
  },
  {
    slug: 'nestle',
    actor: 'Nestlé USA, Inc.',
    date: '2022-10-17',
    source: 'FDA',
    topic: 'Stuffed cookie dough recall notice',
    url: 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/nestle-usa-announces-voluntary-recall-nestler-toll-houser-stuffed-chocolate-chip-cookie-dough-fudge',
    status: 'recall',
    summary: 'Nestlé USA recalled batches of Toll House refrigerated chocolate chip cookie dough with fudge filling over possible pieces of white plastic.',
    locator: 'Company announcement, first two paragraphs and recall status above the summary',
    quote: 'Cookie Dough with Fudge Filling products due to the potential presence of white plastic pieces.',
    limit: 'The FDA lists this recall as complete. It covered the stuffed variety made from June through September 2022.',
    checked: '2026-12-28'
  },
  {
    slug: 'nestle',
    actor: 'Nestlé USA, Inc.',
    date: '2017-12-29',
    source: 'FDA',
    topic: 'Pizza snack recall notice',
    url: 'https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts/nestle-usa-initiates-voluntary-recall-hot-pocketsr-four-cheese-pizza-snack-bites-due-undeclared',
    status: 'recall',
    summary: 'Nestlé USA recalled donated Hot Pockets Four Cheese Pizza Snack Bites in Missouri because the label omitted egg, milk, soy and wheat.',
    locator: 'Company announcement, paragraphs 1–3 and recall status above the summary',
    quote: 'Nestlé USA has initiated a recall of Hot Pockets® Four Cheese Pizza Snack Bites due to misbranding and undeclared allergens.',
    limit: 'The FDA lists this recall as complete. The company excluded supermarket sales from the recall.',
    checked: '2026-12-28'
  }
];
