// Exact strings in the 76-row alias queue. An ID is a candidate identity,
// never proof of an ownership link or of responsibility for the event.
export const aliases = Object.freeze({
  'Ring, LLC': 'ring-llc',
  'Amazon.com Services LLC': 'amazon-com-services',
  'Amazon Services LLC': 'amazon-services',
  'Amazon Data Services, Inc.': 'amazon-data-services',
  'Cigna Health and Life Insurance Co.': 'cigna-health-and-life',
  'Cigna Health and Life Insurance Company': 'cigna-health-and-life',
  'Comcast Cable Communications, LLC': 'comcast-cable-communications',
  'Comcast Business Communications, LLC': 'comcast-business-communications',
  "McDonald's USA, LLC": 'mcdonalds-usa',
  "McDonald's Restaurants Limited": 'mcdonalds-restaurants-limited',
  'Pepsi Beverages Company': 'pepsi-beverages-company',
  'Frito-Lay Inc.': 'frito-lay',
  'Frito-Lay, Inc.': 'frito-lay',
  'Pepsi Bottling Group': 'pepsi-bottling-group',
  'PepsiCo': 'pepsico',
  'Tropicana Products Inc.': 'tropicana-products',
  'Tropicana Products, Inc.': 'tropicana-products',
  'The Gatorade Company': 'gatorade-company',
  'The Quaker Oats Company': 'quaker-oats',
  'Pepsi Beverage Sales LLC': 'pepsi-beverage-sales',
  'Sabra Dipping Company, LLC': 'sabra-dipping',
  'Philip Morris USA Inc.': 'philip-morris-usa',
  'Philip Morris USA, Inc.': 'philip-morris-usa',
  'Philip Morris Benelux BV': 'philip-morris-benelux-bv',
  'Philip Morris Trading SRL': 'philip-morris-trading-srl',
  'United Behavioral Health': 'united-behavioral-health',
  'Optum Medical Care of New Jersey': 'optum-medical-care-nj',
  'Optum Medical Care (OMCNJ)': 'optum-medical-care-nj',
  'OptumRx': 'optumrx-inc',
  'OptumRx Inc.': 'optumrx-inc',
  'UnitedHealthcare of New York, Inc.': 'unitedhealthcare-ny',
  'UnitedHealthcare Benefits Plan of California': 'unitedhealthcare-benefits-ca',
  'UnitedHealthcare Insurance Company': 'unitedhealthcare-insurance',
  'United HealthCare Services Inc.': 'united-healthcare-services',
})

// Inclusive coverage windows for proposing draft relationships only. The two
// dates point to SEC observations, not asserted acquisition/divestiture dates.
// Continuity between observations still needs review for the actual event.
// Do not extrapolate beyond the observations or use these as event evidence.
const sec = (path) => 'https://www.sec.gov/Archives/edgar/data/' + path
function windowFor(ids, parent_id, from, to) {
  const [effective_from, start] = from
  const [effective_to, end] = to
  return ids.map(entity_id => Object.freeze({
    entity_id, parent_id, actor_scope: parent_id ? 'subsidiary' : 'parent',
    effective_from, effective_to,
    primary_source_url: sec(end), supporting_source_url: sec(start),
  }))
}

const pep00 = ['2000-12-30', '77476/000007747601500016/ex21.htm']
const pep25 = ['2025-12-27', '77476/000007747626000007/pepsico202510-kexhibit21.htm']
const unh19 = ['2019-12-31', '731766/000073176620000006/unhex21112312019.htm']
const unh24 = ['2024-12-31', '731766/000073176625000063/unhex21112312024.htm']
const mcd25 = ['2025-12-31', '63908/000006390826000035/mcd1231202510k.pdf#page=74']

export const ownership = Object.freeze([
  ...windowFor(['pepsico'], null, pep00, pep25),
  ...windowFor(['frito-lay'], 'pepsico', pep00, pep25),
  ...windowFor(['quaker-oats'], 'pepsico',
    ['2001-12-29', '77476/000007747602000024/ex21.htm'], pep25),
  ...windowFor(['tropicana-products'], 'pepsico', pep00,
    ['2013-12-28', '77476/000007747614000007/exhibit21.htm']),
  // Sabra was a joint venture during the 2021 incidents. See PepsiCo's
  // 2024 10-K, "Frito-Lay North America", on the subsequent acquisition.
  ...windowFor(['sabra-dipping'], 'pepsico',
    ['2024-12-28', '77476/000007747625000007/pep-20241228.htm'], pep25),
  ...windowFor(['mcdonalds-usa'], 'mcdonalds',
    ['2010-12-31', '63908/000119312511046701/d10k1.pdf#page=69'], mcd25),
  ...windowFor(['mcdonalds-restaurants-limited'], 'mcdonalds',
    ['2024-12-31', '63908/000006390825000012/mcd-ex2110xk.htm'], mcd25),
  // PMI's 2008 spin-off concerned International, not USA. The first
  // boundary is the dated Altria filing, after its January name change.
  ...windowFor(['philip-morris-usa'], 'altria',
    ['2003-03-27', '764180/000095011703001167/a34781.htm'],
    ['2025-12-31', '764180/000076418026000017/mo-20251231.htm']),
  ...windowFor(['philip-morris-benelux-bv', 'philip-morris-trading-srl'], 'philip-morris-international',
    ['2023-12-31', '1413329/000141332924000013/pm-ex21_123123xq4.htm'],
    ['2025-12-31', '1413329/000162828026005939/pm-ex21_123125xq4.htm']),
  ...windowFor(['amazon-com-services', 'amazon-data-services'], 'amazon',
    ['2021-12-31', '1018724/000101872422000005/amzn-20211231xex211.htm'],
    ['2025-12-31', '1018724/000101872426000004/amzn-20251231xex211.htm']),
  // The Nevada entity and the Delaware .com company have different IDs.
  ...windowFor(['amazon-services'], 'amazon',
    ['2018-12-31', '1018724/000101872419000004/amzn-20181231xex211.htm'],
    ['2019-12-31', '1018724/000101872420000004/amzn-20191231xex211.htm']),
  ...windowFor(['comcast-cable-communications', 'comcast-business-communications'], 'comcast',
    ['2014-12-31', '1166691/000119312515068526/d817352dex211.htm'],
    ['2025-12-31', '1166691/000162828026004994/ex21-12312025.htm']),
  ...windowFor(['cigna-health-and-life'], 'cigna',
    ['2019-12-31', '1739940/000173994020000006/ciexh21.htm'],
    ['2025-12-31', '1739940/000173994026000006/exh_21x10-k25q4.htm']),
  // OptumRx is listed as a DBA of the California entity in both exhibits.
  ...windowFor(['united-behavioral-health', 'optumrx-inc', 'unitedhealthcare-ny',
    'unitedhealthcare-benefits-ca'], 'unitedhealth', unh19, unh24),
  ...windowFor(['unitedhealthcare-insurance', 'united-healthcare-services'], 'unitedhealth', unh19,
    ['2025-12-31', '731766/000073176626000062/unhex21112312025.htm']),
])

export function dateSpan(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{3}(-\d{2}(-\d{2})?)?$/.test(value)) return null
  const [year, month, day] = value.split('-')
  if (!month) return [year + '-01-01', year + '-12-31']
  if (+month < 1 || +month > 12) return null
  const last = new Date(Date.UTC(+year, +month, 0)).getUTCDate()
  if (!day) return [value + '-01', value + '-' + last]
  return +day > 0 && +day <= last ? [value, value] : null
}

export function resolveAlias(name, date) {
  const entity_id = typeof name === 'string' && Object.hasOwn(aliases, name) ? aliases[name] : null
  const hold = reason => ({
    entity_id, actor_scope: null, parent_id: null, effective_from: null, effective_to: null,
    primary_source_url: null, supporting_source_url: null, reason,
  })
  if (!entity_id) return hold('unknown_alias')
  if (date == null || date === '') return hold('missing_date')
  const span = dateSpan(date)
  if (!span) return hold('invalid_date')
  const [first, last] = span
  const links = ownership.filter(link => link.entity_id === entity_id)
  if (!links.length) return hold('ownership_unverified')
  const matches = links.filter(link => link.effective_from <= last && link.effective_to >= first)
  if (matches.length > 1) return hold('ambiguous_ownership')
  const link = matches[0]
  if (!link || link.effective_from > first || link.effective_to < last) return hold('outside_coverage')
  return { ...link, reason: null }
}
