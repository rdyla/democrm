// Demo data for the UpScript EHR. Every person, phone number (555-01xx),
// MRN and tracking number here is fictional. Timestamps are computed relative
// to the moment of reset so the demo always looks "live".

import { db } from "./d1";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const PROVIDERS = {
  castillo: "Dr. Naomi Castillo, MD",
  brooks: "Dr. Ethan Brooks, DO",
  ostrowski: "Rachel Ostrowski, FNP-C",
  adeyemi: "Dr. Samuel Adeyemi, MD",
};

const MAIL = "UpScript Mail Pharmacy";

interface SeedPatient {
  id: string;
  mrn: string;
  first: string;
  last: string;
  preferred?: string;
  dob: string;
  sex: "F" | "M";
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  language?: string;
  pharmacy?: string;
  payment?: string;
  provider: string;
  allergies: string[];
  conditions: string[];
  flags?: string[];
  portal?: string;
  createdDaysAgo: number;
}

const PATIENTS: SeedPatient[] = [
  { id: "pt_1001", mrn: "US-100231", first: "Maria", last: "Delgado", dob: "1984-03-14", sex: "F", phone: "+15125550134", email: "maria.delgado@example.com", address: "4120 Duval St", city: "Austin", state: "TX", zip: "78751", language: "Spanish", provider: PROVIDERS.castillo, allergies: ["Penicillin"], conditions: ["Migraine without aura"], flags: ["Interpreter: Spanish", "Shared household phone"], createdDaysAgo: 410 },
  { id: "pt_1002", mrn: "US-100232", first: "Daniel", last: "Delgado", dob: "1981-11-02", sex: "M", phone: "+15125550134", email: "dan.delgado@example.com", address: "4120 Duval St", city: "Austin", state: "TX", zip: "78751", provider: PROVIDERS.adeyemi, allergies: [], conditions: ["Type 2 diabetes mellitus"], flags: ["Shared household phone"], createdDaysAgo: 395 },
  { id: "pt_1003", mrn: "US-100418", first: "Aisha", last: "Bello", dob: "1992-07-21", sex: "F", phone: "+14045550172", email: "aisha.bello@example.com", address: "88 Ponce De Leon Ave NE, Apt 5C", city: "Atlanta", state: "GA", zip: "30308", provider: PROVIDERS.ostrowski, allergies: ["Latex"], conditions: ["Obesity (BMI 32)", "Prediabetes"], createdDaysAgo: 21 },
  { id: "pt_1004", mrn: "US-100509", first: "Kevin", last: "O'Connell", dob: "1977-05-09", sex: "M", phone: "+16175550118", email: "kevin.oconnell@example.com", address: "27 Pleasant St", city: "Boston", state: "MA", zip: "02125", provider: PROVIDERS.brooks, allergies: ["Sulfa drugs"], conditions: ["Erectile dysfunction", "Hypertension (controlled)"], createdDaysAgo: 230 },
  { id: "pt_1005", mrn: "US-100611", first: "Hannah", last: "Kim", dob: "1996-12-30", sex: "F", phone: "+12065550146", email: "hannah.kim@example.com", address: "1501 Pine St, Unit 410", city: "Seattle", state: "WA", zip: "98101", provider: PROVIDERS.ostrowski, allergies: [], conditions: ["Acne vulgaris"], createdDaysAgo: 64 },
  { id: "pt_1006", mrn: "US-100702", first: "Robert", last: "Thibodeaux", preferred: "Bobby", dob: "1959-08-17", sex: "M", phone: "+15045550163", email: "r.thibodeaux@example.com", address: "2215 Magazine St", city: "New Orleans", state: "LA", zip: "70130", pharmacy: "Partner pickup · Crescent City Rx", payment: "insurance", provider: PROVIDERS.adeyemi, allergies: ["Aspirin"], conditions: ["COPD", "Seasonal allergies"], flags: ["Hard of hearing — speak slowly"], createdDaysAgo: 520 },
  { id: "pt_1007", mrn: "US-100744", first: "Linda", last: "Park", dob: "1968-02-25", sex: "F", phone: "+17145550191", email: "linda.park@example.com", address: "12 Bluebell", city: "Irvine", state: "CA", zip: "92618", provider: PROVIDERS.castillo, allergies: [], conditions: ["Open-angle glaucoma"], createdDaysAgo: 300 },
  { id: "pt_1008", mrn: "US-100815", first: "Marcus", last: "Johnson", dob: "1988-09-12", sex: "M", phone: "+13125550127", email: "marcus.j@example.com", address: "3300 N Lake Shore Dr, Apt 12F", city: "Chicago", state: "IL", zip: "60657", provider: PROVIDERS.brooks, allergies: ["Codeine"], conditions: ["Peripheral neuropathy"], createdDaysAgo: 150 },
  { id: "pt_1009", mrn: "US-100903", first: "Sofia", last: "Rossi", dob: "1990-04-03", sex: "F", phone: "+16465550109", email: "sofia.rossi@example.com", address: "245 E 19th St, Apt 3R", city: "New York", state: "NY", zip: "10003", provider: PROVIDERS.ostrowski, allergies: [], conditions: ["Contraception management"], createdDaysAgo: 340 },
  { id: "pt_1010", mrn: "US-101022", first: "Tyrone", last: "Washington", dob: "1973-01-28", sex: "M", phone: "+17135550155", email: "tyrone.washington@example.com", address: "5810 Kirby Dr", city: "Houston", state: "TX", zip: "77005", payment: "insurance", provider: PROVIDERS.adeyemi, allergies: ["NSAIDs"], conditions: ["Type 2 diabetes mellitus", "Hyperlipidemia"], flags: ["Clinical follow-up required"], createdDaysAgo: 610 },
  { id: "pt_1011", mrn: "US-101130", first: "Emily", last: "Nguyen", dob: "2001-06-15", sex: "F", phone: "+19165550138", email: "emily.nguyen@example.com", address: "1907 P St", city: "Sacramento", state: "CA", zip: "95811", provider: PROVIDERS.ostrowski, allergies: ["Tetracyclines"], conditions: ["Hormonal acne"], createdDaysAgo: 9 },
  { id: "pt_1012", mrn: "US-101204", first: "James", last: "Holloway", dob: "1964-10-07", sex: "M", phone: "+16025550182", email: "jholloway@example.com", address: "7720 E Camelback Rd", city: "Phoenix", state: "AZ", zip: "85251", provider: PROVIDERS.brooks, allergies: [], conditions: ["Androgenetic alopecia"], createdDaysAgo: 275 },
  { id: "pt_1013", mrn: "US-101317", first: "Grace", last: "Thompson", dob: "1955-03-19", sex: "F", phone: "+18015550124", email: "grace.thompson@example.com", address: "640 E 100 S", city: "Salt Lake City", state: "UT", zip: "84102", payment: "insurance", provider: PROVIDERS.castillo, allergies: ["Shellfish (contrast dye caution)"], conditions: ["Chronic migraine", "Osteopenia"], createdDaysAgo: 480 },
  { id: "pt_1014", mrn: "US-101402", first: "Luis", last: "Herrera", dob: "1999-11-23", sex: "M", phone: "+12105550167", email: "luis.herrera@example.com", address: "319 Nogalitos St", city: "San Antonio", state: "TX", zip: "78204", language: "Spanish", provider: PROVIDERS.adeyemi, allergies: [], conditions: ["Allergic rhinitis"], flags: ["Interpreter: Spanish"], createdDaysAgo: 120 },
  { id: "pt_1015", mrn: "US-101511", first: "Olivia", last: "Bennett", dob: "1986-08-08", sex: "F", phone: "+19195550149", email: "olivia.bennett@example.com", address: "410 Glenwood Ave", city: "Raleigh", state: "NC", zip: "27603", provider: PROVIDERS.ostrowski, allergies: [], conditions: ["Obesity (BMI 31)"], createdDaysAgo: 88 },
  { id: "pt_1016", mrn: "US-101623", first: "Ahmed", last: "Hassan", dob: "1979-04-30", sex: "M", phone: "+13135550193", email: "ahmed.hassan@example.com", address: "15100 Michigan Ave", city: "Dearborn", state: "MI", zip: "48126", provider: PROVIDERS.brooks, allergies: ["NSAIDs"], conditions: ["Low back pain with muscle spasm"], portal: "locked", createdDaysAgo: 45 },
];

interface SeedRx {
  id: string;
  rx: string;
  patient: string;
  med: string;
  strength: string;
  sig: string;
  qty: string;
  category: string;
  status: string;
  prescriber: string;
  refills: number;
  method?: "mail" | "pickup";
  fulfillment: string;
  carrier?: string;
  tracking?: string;
  writtenDaysAgo: number;
  filledDaysAgo?: number;
  nextRefillInDays?: number;
}

const RXS: SeedRx[] = [
  { id: "rx_2001", rx: "RX-4410231", patient: "pt_1001", med: "Sumatriptan", strength: "50 mg tablet", sig: "Take 1 tablet at migraine onset; may repeat once after 2 hours. Max 200 mg/day.", qty: "9 tablets", category: "Migraine", status: "active", prescriber: PROVIDERS.castillo, refills: 3, fulfillment: "delivered", carrier: "USPS", tracking: "9400 1118 9922 3301 4410 21", writtenDaysAgo: 40, filledDaysAgo: 12, nextRefillInDays: 18 },
  { id: "rx_2002", rx: "RX-4410232", patient: "pt_1002", med: "Metformin ER", strength: "500 mg tablet", sig: "Take 2 tablets by mouth once daily with evening meal.", qty: "180 tablets", category: "Diabetes Management", status: "active", prescriber: PROVIDERS.adeyemi, refills: 1, fulfillment: "processing", writtenDaysAgo: 170, filledDaysAgo: 88, nextRefillInDays: 2 },
  { id: "rx_2003", rx: "RX-4410418", patient: "pt_1003", med: "Semaglutide", strength: "0.5 mg/0.5 mL pen", sig: "Inject 0.5 mg subcutaneously once weekly.", qty: "1 pen (4 doses)", category: "Weight Loss", status: "pending-review", prescriber: PROVIDERS.ostrowski, refills: 0, fulfillment: "none", writtenDaysAgo: 2 },
  { id: "rx_2004", rx: "RX-4410509", patient: "pt_1004", med: "Sildenafil", strength: "50 mg tablet", sig: "Take 1 tablet 1 hour before activity as needed. Max 1 dose/day.", qty: "10 tablets", category: "Men's Health", status: "active", prescriber: PROVIDERS.brooks, refills: 5, fulfillment: "delivered", carrier: "UPS", tracking: "1Z 999 AA1 01 2345 6784", writtenDaysAgo: 60, filledDaysAgo: 20 },
  { id: "rx_2005", rx: "RX-4410611", patient: "pt_1005", med: "Tretinoin", strength: "0.05% cream, 45 g", sig: "Apply a pea-sized amount to face nightly.", qty: "1 tube", category: "Dermatology & Beauty", status: "active", prescriber: PROVIDERS.ostrowski, refills: 2, fulfillment: "delayed", carrier: "USPS", tracking: "9400 1118 9922 3301 4406 11", writtenDaysAgo: 15, filledDaysAgo: 11 },
  { id: "rx_2006", rx: "RX-4410702", patient: "pt_1006", med: "Albuterol HFA", strength: "90 mcg/actuation inhaler", sig: "Inhale 2 puffs every 4–6 hours as needed for shortness of breath.", qty: "1 inhaler (200 puffs)", category: "Respiratory", status: "active", prescriber: PROVIDERS.adeyemi, refills: 4, method: "pickup", fulfillment: "ready-for-pickup", writtenDaysAgo: 30, filledDaysAgo: 1 },
  { id: "rx_2007", rx: "RX-4410703", patient: "pt_1006", med: "Fluticasone propionate", strength: "50 mcg nasal spray", sig: "2 sprays in each nostril once daily.", qty: "16 g bottle", category: "Respiratory", status: "active", prescriber: PROVIDERS.adeyemi, refills: 2, method: "pickup", fulfillment: "picked-up", writtenDaysAgo: 95, filledDaysAgo: 34, nextRefillInDays: -4 },
  { id: "rx_2008", rx: "RX-4410744", patient: "pt_1007", med: "Latanoprost", strength: "0.005% ophthalmic solution", sig: "Instill 1 drop in each eye every evening.", qty: "2.5 mL bottle", category: "Eye Care", status: "active", prescriber: PROVIDERS.castillo, refills: 6, fulfillment: "shipped", carrier: "USPS", tracking: "9400 1118 9922 3301 4407 44", writtenDaysAgo: 120, filledDaysAgo: 2, nextRefillInDays: 28 },
  { id: "rx_2009", rx: "RX-4410815", patient: "pt_1008", med: "Gabapentin", strength: "300 mg capsule", sig: "Take 1 capsule by mouth three times daily.", qty: "90 capsules", category: "Pain & Nerve Management", status: "on-hold", prescriber: PROVIDERS.brooks, refills: 0, fulfillment: "none", writtenDaysAgo: 95, filledDaysAgo: 33 },
  { id: "rx_2010", rx: "RX-4410903", patient: "pt_1009", med: "Norgestimate / ethinyl estradiol", strength: "0.25 mg/35 mcg tablet", sig: "Take 1 tablet by mouth daily.", qty: "3 packs (84 tablets)", category: "Women's Health", status: "active", prescriber: PROVIDERS.ostrowski, refills: 3, fulfillment: "delivered", carrier: "USPS", tracking: "9400 1118 9922 3301 4409 03", writtenDaysAgo: 200, filledDaysAgo: 25, nextRefillInDays: 59 },
  { id: "rx_2011", rx: "RX-4411022", patient: "pt_1010", med: "Metformin", strength: "1000 mg tablet", sig: "Take 1 tablet by mouth twice daily with meals.", qty: "180 tablets", category: "Diabetes Management", status: "active", prescriber: PROVIDERS.adeyemi, refills: 2, fulfillment: "delivered", carrier: "FedEx", tracking: "7749 3021 8840", writtenDaysAgo: 140, filledDaysAgo: 45 },
  { id: "rx_2012", rx: "RX-4411023", patient: "pt_1010", med: "Glipizide", strength: "5 mg tablet", sig: "Take 1 tablet by mouth daily before breakfast.", qty: "30 tablets", category: "Diabetes Management", status: "active", prescriber: PROVIDERS.adeyemi, refills: 1, fulfillment: "delivered", carrier: "FedEx", tracking: "7749 3021 9915", writtenDaysAgo: 9, filledDaysAgo: 6 },
  { id: "rx_2013", rx: "RX-4411130", patient: "pt_1011", med: "Spironolactone", strength: "50 mg tablet", sig: "Take 1 tablet by mouth daily.", qty: "30 tablets", category: "Dermatology & Beauty", status: "pending-review", prescriber: PROVIDERS.ostrowski, refills: 0, fulfillment: "none", writtenDaysAgo: 1 },
  { id: "rx_2014", rx: "RX-4411204", patient: "pt_1012", med: "Finasteride", strength: "1 mg tablet", sig: "Take 1 tablet by mouth daily.", qty: "90 tablets", category: "Men's Health", status: "active", prescriber: PROVIDERS.brooks, refills: 3, fulfillment: "delivered", carrier: "USPS", tracking: "9400 1118 9922 3301 4412 04", writtenDaysAgo: 180, filledDaysAgo: 70, nextRefillInDays: 20 },
  { id: "rx_2015", rx: "RX-4411317", patient: "pt_1013", med: "Rizatriptan ODT", strength: "10 mg orally disintegrating tablet", sig: "Dissolve 1 tablet on tongue at migraine onset; may repeat in 2 hours. Max 30 mg/day.", qty: "12 tablets", category: "Migraine", status: "active", prescriber: PROVIDERS.castillo, refills: 0, fulfillment: "delivered", carrier: "USPS", tracking: "9400 1118 9922 3301 4413 17", writtenDaysAgo: 330, filledDaysAgo: 29, nextRefillInDays: 1 },
  { id: "rx_2016", rx: "RX-4411402", patient: "pt_1014", med: "Cetirizine", strength: "10 mg tablet", sig: "Take 1 tablet by mouth daily.", qty: "90 tablets", category: "Respiratory", status: "discontinued", prescriber: PROVIDERS.adeyemi, refills: 0, fulfillment: "delivered", writtenDaysAgo: 120, filledDaysAgo: 120 },
  { id: "rx_2017", rx: "RX-4411511", patient: "pt_1015", med: "Naltrexone / bupropion ER", strength: "8 mg/90 mg tablet", sig: "Titrate per schedule to 2 tablets twice daily.", qty: "120 tablets", category: "Weight Loss", status: "active", prescriber: PROVIDERS.ostrowski, refills: 2, fulfillment: "shipped", carrier: "UPS", tracking: "1Z 999 AA1 01 8841 2297", writtenDaysAgo: 80, filledDaysAgo: 3, nextRefillInDays: 27 },
  { id: "rx_2018", rx: "RX-4411623", patient: "pt_1016", med: "Cyclobenzaprine", strength: "10 mg tablet", sig: "Take 1 tablet by mouth at bedtime as needed for muscle spasm.", qty: "15 tablets", category: "Pain & Nerve Management", status: "approved", prescriber: PROVIDERS.brooks, refills: 0, fulfillment: "processing", writtenDaysAgo: 1 },
];

interface SeedVisit {
  id: string;
  patient: string;
  type: "async" | "video" | "phone";
  category: string;
  reason: string;
  provider: string;
  status: string;
  at: number; // ms offset from now (negative = past)
  outcome?: string;
}

const VISITS: SeedVisit[] = [
  { id: "vs_3001", patient: "pt_1001", type: "async", category: "Migraine", reason: "Migraine treatment renewal", provider: PROVIDERS.castillo, status: "completed", at: -40 * DAY, outcome: "Sumatriptan 50 mg renewed, 3 refills." },
  { id: "vs_3002", patient: "pt_1002", type: "video", category: "Diabetes Management", reason: "6-month diabetes follow-up", provider: PROVIDERS.adeyemi, status: "completed", at: -170 * DAY, outcome: "A1c 6.9%. Continue Metformin ER." },
  { id: "vs_3003", patient: "pt_1003", type: "async", category: "Weight Loss", reason: "GLP-1 weight management intake", provider: PROVIDERS.ostrowski, status: "in-review", at: -2 * DAY },
  { id: "vs_3004", patient: "pt_1004", type: "async", category: "Men's Health", reason: "ED treatment consultation", provider: PROVIDERS.brooks, status: "completed", at: -60 * DAY, outcome: "Sildenafil 50 mg prescribed. BP reviewed." },
  { id: "vs_3005", patient: "pt_1005", type: "async", category: "Dermatology & Beauty", reason: "Acne treatment — photo review", provider: PROVIDERS.ostrowski, status: "completed", at: -15 * DAY, outcome: "Tretinoin 0.05% started." },
  { id: "vs_3006", patient: "pt_1006", type: "phone", category: "Respiratory", reason: "COPD rescue inhaler refill", provider: PROVIDERS.adeyemi, status: "completed", at: -30 * DAY, outcome: "Albuterol HFA renewed." },
  { id: "vs_3007", patient: "pt_1008", type: "video", category: "Pain & Nerve Management", reason: "Neuropathy follow-up (required for Gabapentin renewal)", provider: PROVIDERS.brooks, status: "requested", at: 3 * DAY },
  { id: "vs_3008", patient: "pt_1009", type: "async", category: "Women's Health", reason: "Birth control renewal", provider: PROVIDERS.ostrowski, status: "completed", at: -200 * DAY, outcome: "12-month supply approved." },
  { id: "vs_3009", patient: "pt_1010", type: "video", category: "Diabetes Management", reason: "Medication adjustment — added Glipizide", provider: PROVIDERS.adeyemi, status: "completed", at: -9 * DAY, outcome: "A1c 8.4%. Glipizide 5 mg added." },
  { id: "vs_3010", patient: "pt_1010", type: "video", category: "Diabetes Management", reason: "Urgent follow-up: hypoglycemia symptoms", provider: PROVIDERS.adeyemi, status: "scheduled", at: 1 * DAY + 2 * HOUR },
  { id: "vs_3011", patient: "pt_1011", type: "async", category: "Dermatology & Beauty", reason: "Hormonal acne intake", provider: PROVIDERS.ostrowski, status: "in-review", at: -1 * DAY },
  { id: "vs_3012", patient: "pt_1013", type: "video", category: "Migraine", reason: "Annual migraine review", provider: PROVIDERS.castillo, status: "scheduled", at: 5 * DAY },
  { id: "vs_3013", patient: "pt_1015", type: "async", category: "Weight Loss", reason: "Weight management check-in", provider: PROVIDERS.ostrowski, status: "completed", at: -80 * DAY, outcome: "Continue current dose. Down 11 lb." },
  { id: "vs_3014", patient: "pt_1016", type: "async", category: "Pain & Nerve Management", reason: "Acute low back pain", provider: PROVIDERS.brooks, status: "completed", at: -1 * DAY, outcome: "Cyclobenzaprine approved. NSAID allergy noted." },
];

interface SeedNote {
  author: string;
  type: "agent" | "system" | "virtual-agent" | "integration" | "clinician";
  body: string;
  at: number; // minutes ago
}

interface SeedCase {
  id: string;
  seq: number;
  patient: string | null;
  callerName?: string;
  callerPhone?: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  queue: string;
  assignedTo?: string;
  channel: string;
  source: string;
  rx?: string;
  engagement?: string;
  call?: string;
  createdMinAgo: number;
  resolvedMinAgo?: number;
  notes: SeedNote[];
}

const ZVA = "Zoom Virtual Agent";
const CASES: SeedCase[] = [
  {
    id: "case_5001", seq: 10421, patient: "pt_1003", subject: "Semaglutide — status of provider review",
    description: "Patient called asking when her weight-loss prescription will be approved. Intake submitted 2 days ago.",
    category: "prescription-status", priority: "normal", status: "new", queue: "Pharmacy", channel: "virtual-agent", source: ZVA,
    rx: "rx_2003", engagement: "eng_demo_7f3a21", createdMinAgo: 12,
    notes: [
      { author: ZVA, type: "virtual-agent", body: "Caller identity verified (phone + date of birth). Intent: prescription status. Rx RX-4410418 is pending provider review.", at: 12 },
      { author: ZVA, type: "virtual-agent", body: "Caller asked to speak with a person about timing and cost. Case created and call transferred to Pharmacy queue.", at: 11 },
    ],
  },
  {
    id: "case_5002", seq: 10420, patient: "pt_1010", subject: "Dizziness and shakiness since starting Glipizide",
    description: "Patient reports two episodes of shakiness, sweating and dizziness before lunch this week. Home glucose reading 61 mg/dL.",
    category: "side-effects", priority: "urgent", status: "escalated", queue: "Clinical Review", assignedTo: PROVIDERS.adeyemi,
    channel: "phone", source: "Agent desktop", rx: "rx_2012", call: "call_6002", createdMinAgo: 95,
    notes: [
      { author: "Jasmine Ortiz (Patient Support)", type: "agent", body: "Patient reports low blood sugar symptoms after starting Glipizide 6 days ago. Advised to follow hypoglycemia instructions on file and call 911 if symptoms worsen. Escalated to Clinical Review.", at: 93 },
      { author: PROVIDERS.adeyemi, type: "clinician", body: "Reviewed. Hold Glipizide until video visit tomorrow. Patient to check glucose before meals and log readings.", at: 40 },
    ],
  },
  {
    id: "case_5003", seq: 10419, patient: "pt_1005", subject: "Tretinoin shipment delayed in transit",
    description: "USPS tracking hasn't updated in 6 days. Patient is out of medication.",
    category: "order-shipping", priority: "high", status: "pending", queue: "Pharmacy", assignedTo: "Devon Price",
    channel: "chat", source: "Web chat", rx: "rx_2005", createdMinAgo: 26 * 60,
    notes: [
      { author: "Devon Price (Pharmacy)", type: "agent", body: "Opened carrier trace with USPS. If there's no update in 24 hours we'll reship at no cost.", at: 25 * 60 },
    ],
  },
  {
    id: "case_5004", seq: 10418, patient: "pt_1008", subject: "Gabapentin on hold — needs follow-up visit",
    description: "Refill request blocked: provider requires a video follow-up before renewing Gabapentin.",
    category: "visit-scheduling", priority: "normal", status: "open", queue: "Patient Support", assignedTo: "Jasmine Ortiz",
    channel: "ivr", source: "ZCC flow", rx: "rx_2009", createdMinAgo: 5 * 60,
    notes: [
      { author: "ZCC flow · Refill line", type: "integration", body: "Caller matched by phone and entered DOB. Refill request for RX-4410815 rejected: Rx on hold. Case created automatically.", at: 5 * 60 },
      { author: "Jasmine Ortiz (Patient Support)", type: "agent", body: "Left voicemail offering video visit slots on Thursday and Friday.", at: 3 * 60 },
    ],
  },
  {
    id: "case_5005", seq: 10417, patient: "pt_1009", subject: "Charged twice for October refill",
    description: "Patient sees two charges of $15.00 on 10/14 for the same order.",
    category: "billing", priority: "normal", status: "open", queue: "Billing", assignedTo: "Morgan Lee",
    channel: "phone", source: "Agent desktop", call: "call_6004", createdMinAgo: 2 * DAY / MIN,
    notes: [
      { author: "Morgan Lee (Billing)", type: "agent", body: "Confirmed duplicate authorization. Refund of $15.00 submitted; 3–5 business days.", at: 2 * DAY / MIN - 30 },
    ],
  },
  {
    id: "case_5006", seq: 10416, patient: "pt_1002", subject: "Metformin ER refill — due in 2 days",
    description: "Patient requested an early refill ahead of travel.",
    category: "refill-request", priority: "normal", status: "open", queue: "Pharmacy",
    channel: "virtual-agent", source: ZVA, rx: "rx_2002", engagement: "eng_demo_51c0e8", createdMinAgo: 7 * 60,
    notes: [
      { author: ZVA, type: "virtual-agent", body: "Two patients share this phone number; caller identified as Daniel Delgado by date of birth. Refill requested for RX-4410232.", at: 7 * 60 },
    ],
  },
  {
    id: "case_5007", seq: 10415, patient: "pt_1016", subject: "Locked out of patient portal",
    description: "Too many failed sign-in attempts. Patient can't see approved prescription.",
    category: "account-access", priority: "low", status: "new", queue: "Patient Support",
    channel: "virtual-agent", source: ZVA, engagement: "eng_demo_c22d90", createdMinAgo: 48,
    notes: [
      { author: ZVA, type: "virtual-agent", body: "Caller verified. Self-service reset link sent by SMS failed; caller requested an agent. Case created.", at: 48 },
    ],
  },
  {
    id: "case_5008", seq: 10414, patient: "pt_1014", subject: "Cancel allergy subscription",
    description: "Patient asked to cancel auto-refill; symptoms resolved.",
    category: "cancellation", priority: "low", status: "resolved", queue: "Billing", assignedTo: "Morgan Lee",
    channel: "phone", source: "Agent desktop", rx: "rx_2016", createdMinAgo: 4 * DAY / MIN, resolvedMinAgo: 4 * DAY / MIN - 20,
    notes: [
      { author: "Morgan Lee (Billing)", type: "agent", body: "Auto-refill cancelled and Rx discontinued per patient request. Confirmation email sent (Spanish).", at: 4 * DAY / MIN - 20 },
    ],
  },
  {
    id: "case_5009", seq: 10413, patient: "pt_1013", subject: "Rizatriptan refill — no refills remaining",
    description: "Needs renewal from provider before next fill.",
    category: "refill-request", priority: "high", status: "pending", queue: "Clinical Review", assignedTo: PROVIDERS.castillo,
    channel: "portal", source: "Patient portal", rx: "rx_2015", createdMinAgo: 20 * 60,
    notes: [
      { author: "System", type: "system", body: "Renewal request routed to prescribing provider.", at: 20 * 60 },
    ],
  },
  {
    id: "case_5010", seq: 10412, patient: "pt_1006", subject: "Confirm pickup location for inhaler",
    description: "Patient wanted to confirm the inhaler is ready at partner pharmacy.",
    category: "order-shipping", priority: "low", status: "closed", queue: "Pharmacy", assignedTo: "Devon Price",
    channel: "phone", source: "Agent desktop", rx: "rx_2006", call: "call_6006", createdMinAgo: 22 * 60, resolvedMinAgo: 21 * 60,
    notes: [
      { author: "Devon Price (Pharmacy)", type: "agent", body: "Confirmed ready for pickup at Crescent City Rx. Patient will pick up tomorrow.", at: 21 * 60 },
    ],
  },
  {
    id: "case_5011", seq: 10411, patient: null, callerName: "Unverified caller", callerPhone: "+17025550111",
    subject: "Caller asking about weight-loss treatment pricing",
    description: "Prospective patient; no chart match for caller ID. Interested in GLP-1 program pricing.",
    category: "general", priority: "low", status: "open", queue: "Patient Support",
    channel: "virtual-agent", source: ZVA, engagement: "eng_demo_0b77aa", createdMinAgo: 3 * 60,
    notes: [
      { author: ZVA, type: "virtual-agent", body: "No patient match for caller phone. Shared pricing page link; caller requested a callback.", at: 3 * 60 },
    ],
  },
  {
    id: "case_5012", seq: 10410, patient: "pt_1004", subject: "Question about taking Sildenafil with blood pressure meds",
    description: "Patient started amlodipine via his PCP and wants to confirm it's safe.",
    category: "side-effects", priority: "high", status: "resolved", queue: "Clinical Review", assignedTo: PROVIDERS.brooks,
    channel: "phone", source: "Agent desktop", rx: "rx_2004", createdMinAgo: 6 * DAY / MIN, resolvedMinAgo: 6 * DAY / MIN - 180,
    notes: [
      { author: PROVIDERS.brooks, type: "clinician", body: "Reviewed: no nitrates. OK to continue; counseled on dizziness when standing up. Chart updated.", at: 6 * DAY / MIN - 180 },
    ],
  },
];

interface SeedCall {
  id: string;
  patient: string | null;
  direction: "inbound" | "outbound";
  phone: string;
  minAgo: number;
  duration: number;
  disposition: string;
  notes: string;
  engagement: string;
}

const CALLS: SeedCall[] = [
  { id: "call_6001", patient: "pt_1003", direction: "inbound", phone: "+14045550172", minAgo: 11, duration: 0, disposition: "completed", notes: "Transferred from Virtual Agent — Rx status.", engagement: "eng_demo_7f3a21" },
  { id: "call_6002", patient: "pt_1010", direction: "inbound", phone: "+17135550155", minAgo: 96, duration: 412, disposition: "completed", notes: "Hypoglycemia symptoms — escalated to Clinical Review.", engagement: "eng_demo_19ab44" },
  { id: "call_6003", patient: "pt_1008", direction: "outbound", phone: "+13125550127", minAgo: 180, duration: 38, disposition: "voicemail", notes: "Left VM re: follow-up visit scheduling.", engagement: "eng_demo_2210fe" },
  { id: "call_6004", patient: "pt_1009", direction: "inbound", phone: "+16465550109", minAgo: 2 * 24 * 60, duration: 265, disposition: "completed", notes: "Duplicate charge — refund submitted.", engagement: "eng_demo_88d1c3" },
  { id: "call_6005", patient: "pt_1002", direction: "inbound", phone: "+15125550134", minAgo: 7 * 60, duration: 0, disposition: "completed", notes: "Handled fully by Virtual Agent.", engagement: "eng_demo_51c0e8" },
  { id: "call_6006", patient: "pt_1006", direction: "inbound", phone: "+15045550163", minAgo: 22 * 60, duration: 148, disposition: "completed", notes: "Pickup confirmation.", engagement: "eng_demo_6c4e02" },
  { id: "call_6007", patient: null, direction: "inbound", phone: "+17025550111", minAgo: 3 * 60, duration: 0, disposition: "callback-scheduled", notes: "Prospective patient — pricing.", engagement: "eng_demo_0b77aa" },
];

export async function resetDemoData(): Promise<{ patients: number; cases: number }> {
  const d = db();
  const now = Date.now();
  const stmts: D1PreparedStatement[] = [
    d.prepare("DELETE FROM case_notes"),
    d.prepare("DELETE FROM cases"),
    d.prepare("DELETE FROM prescriptions"),
    d.prepare("DELETE FROM visits"),
    d.prepare("DELETE FROM call_activity"),
    d.prepare("DELETE FROM api_request_log"),
    d.prepare("DELETE FROM patients"),
  ];

  for (const p of PATIENTS) {
    stmts.push(
      d
        .prepare(
          `INSERT INTO patients (id, mrn, first_name, last_name, preferred_name, date_of_birth, sex, phone, email,
            address_line, city, state, zip, preferred_language, pharmacy, payment_type, primary_provider,
            allergies, conditions, flags, portal_status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          p.id, p.mrn, p.first, p.last, p.preferred ?? "", p.dob, p.sex, p.phone, p.email,
          p.address, p.city, p.state, p.zip, p.language ?? "English", p.pharmacy ?? MAIL,
          p.payment ?? "self-pay", p.provider, JSON.stringify(p.allergies), JSON.stringify(p.conditions),
          JSON.stringify(p.flags ?? []), p.portal ?? "active", now - p.createdDaysAgo * DAY, now - p.createdDaysAgo * DAY,
        ),
    );
  }

  for (const r of RXS) {
    stmts.push(
      d
        .prepare(
          `INSERT INTO prescriptions (id, rx_number, patient_id, medication, strength, sig, quantity, treatment_category,
            status, prescriber, refills_remaining, fulfillment_method, fulfillment_status, carrier, tracking_number,
            written_at, last_filled_at, next_refill_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          r.id, r.rx, r.patient, r.med, r.strength, r.sig, r.qty, r.category, r.status, r.prescriber, r.refills,
          r.method ?? "mail", r.fulfillment, r.carrier ?? "", r.tracking ?? "",
          now - r.writtenDaysAgo * DAY,
          r.filledDaysAgo != null ? now - r.filledDaysAgo * DAY : null,
          r.nextRefillInDays != null ? now + r.nextRefillInDays * DAY : null,
          now - r.writtenDaysAgo * DAY, now,
        ),
    );
  }

  for (const v of VISITS) {
    const at = now + v.at;
    stmts.push(
      d
        .prepare(
          `INSERT INTO visits (id, patient_id, visit_type, treatment_category, reason, provider, status, scheduled_at, completed_at, outcome, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          v.id, v.patient, v.type, v.category, v.reason, v.provider, v.status, at,
          v.status === "completed" ? at : null, v.outcome ?? "", Math.min(at, now),
        ),
    );
  }

  for (const c of CALLS) {
    const started = now - c.minAgo * MIN;
    stmts.push(
      d
        .prepare(
          `INSERT INTO call_activity (id, patient_id, direction, phone_number, started_at, ended_at, duration_seconds,
            disposition, notes, zoom_engagement_id, raw_event, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
        )
        .bind(
          c.id, c.patient, c.direction, c.phone, started, started + c.duration * 1000, c.duration,
          c.disposition, c.notes, c.engagement, started,
        ),
    );
  }

  const callByEngagement = new Map(CALLS.map((c) => [c.engagement, c.id]));
  for (const c of CASES) {
    const created = now - c.createdMinAgo * MIN;
    const lastNote = c.notes.length ? Math.min(...c.notes.map((n) => n.at)) : c.createdMinAgo;
    stmts.push(
      d
        .prepare(
          `INSERT INTO cases (id, seq, patient_id, caller_name, caller_phone, subject, description, category, priority,
            status, queue, assigned_to, channel, source_system, prescription_id, call_activity_id, zoom_engagement_id,
            created_at, updated_at, resolved_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          c.id, c.seq, c.patient, c.callerName ?? "", c.callerPhone ?? "", c.subject, c.description, c.category,
          c.priority, c.status, c.queue, c.assignedTo ?? "", c.channel, c.source, c.rx ?? null,
          c.call ?? (c.engagement ? callByEngagement.get(c.engagement) ?? null : null), c.engagement ?? null,
          created, now - lastNote * MIN, c.resolvedMinAgo != null ? now - c.resolvedMinAgo * MIN : null,
        ),
    );
    c.notes.forEach((n, i) => {
      stmts.push(
        d
          .prepare(
            "INSERT INTO case_notes (id, case_id, author, author_type, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
          )
          .bind(`note_${c.id.slice(5)}_${i}`, c.id, n.author, n.type, n.body, now - n.at * MIN),
      );
    });
  }

  await d.batch(stmts);
  return { patients: PATIENTS.length, cases: CASES.length };
}
