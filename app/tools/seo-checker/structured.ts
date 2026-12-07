import { formatJson } from "~/lib/json";
import type { Finding } from "./logic";

export type ValueKind = "price" | "currency" | "availability" | "date" | "number";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

type Node = { [key: string]: Json };

type Rule = "number" | "count" | "position" | Exclude<ValueKind, "number">;

type Check = {
  missing: Set<string>;
  oneOf: string[][];
  recommended: Set<string>;
  values: Map<string, { kind: ValueKind; example: string }>;
  expired: string | null;
  faq: boolean;
  today: string;
};

const productTypes = new Set(["Product", "IndividualProduct", "ProductModel", "SomeProducts"]);

const articleTypes = new Set([
  "Article",
  "NewsArticle",
  "BlogPosting",
  "AnalysisNewsArticle",
  "AskPublicNewsArticle",
  "BackgroundNewsArticle",
  "OpinionNewsArticle",
  "ReportageNewsArticle",
  "ReviewNewsArticle",
  "Report",
  "SatiricalArticle",
  "ScholarlyArticle",
  "TechArticle",
]);

const organizationTypes = new Set([
  "Organization",
  "Airline",
  "Corporation",
  "EducationalOrganization",
  "GovernmentOrganization",
  "MedicalOrganization",
  "NewsMediaOrganization",
  "NGO",
  "OnlineBusiness",
  "OnlineStore",
  "PerformingGroup",
  "ResearchOrganization",
  "SportsOrganization",
]);

const localBusinessTypes = new Set(
  (
    "LocalBusiness AnimalShelter ArchiveOrganization AutomotiveBusiness AutoBodyShop AutoDealer AutoPartsStore AutoRental AutoRepair AutoWash " +
    "GasStation MotorcycleDealer MotorcycleRepair ChildCare Dentist DryCleaningOrLaundry EmergencyService FireStation Hospital PoliceStation " +
    "EmploymentAgency EntertainmentBusiness AdultEntertainment AmusementPark ArtGallery Casino ComedyClub MovieTheater NightClub FinancialService " +
    "AccountingService AutomatedTeller BankOrCreditUnion InsuranceAgency FoodEstablishment Bakery BarOrPub Brewery CafeOrCoffeeShop Distillery " +
    "FastFoodRestaurant IceCreamShop Restaurant Winery GovernmentOffice PostOffice HealthAndBeautyBusiness BeautySalon DaySpa HairSalon HealthClub " +
    "NailSalon TattooParlor HomeAndConstructionBusiness Electrician GeneralContractor HVACBusiness HousePainter Locksmith MovingCompany Plumber " +
    "RoofingContractor InternetCafe LegalService Attorney Notary Library LodgingBusiness BedAndBreakfast Campground Hostel Hotel Motel Resort " +
    "VacationRental MedicalBusiness CommunityHealth Dermatology DietNutrition Emergency Geriatric Gynecologic MedicalClinic Midwifery Nursing " +
    "Obstetric Oncologic Optician Optometric Otolaryngologic Pediatric Pharmacy Physician Physiotherapy PlasticSurgery Podiatric PrimaryCare " +
    "Psychiatric PublicHealth ProfessionalService RadioStation RealEstateAgent RecyclingCenter SelfStorage ShoppingCenter SportsActivityLocation " +
    "BowlingAlley ExerciseGym GolfCourse PublicSwimmingPool SkiResort SportsClub StadiumOrArena TennisComplex Store BikeStore BookStore " +
    "ClothingStore ComputerStore ConvenienceStore DepartmentStore ElectronicsStore Florist FurnitureStore GardenStore GroceryStore HardwareStore " +
    "HobbyShop HomeGoodsStore JewelryStore LiquorStore MensClothingStore MobilePhoneStore MovieRentalStore MusicStore OfficeEquipmentStore " +
    "OutletStore PawnShop PetStore ShoeStore SportingGoodsStore TireShop ToyStore WholesaleStore TelevisionStation TouristInformationCenter " +
    "TravelAgency"
  ).split(" "),
);

const eventTypes = new Set(
  (
    "Event BusinessEvent ChildrensEvent ComedyEvent DanceEvent EducationEvent EventSeries ExhibitionEvent Festival FoodEvent Hackathon " +
    "LiteraryEvent MusicEvent SaleEvent ScreeningEvent SocialEvent SportsEvent TheaterEvent VisualArtsEvent"
  ).split(" "),
);

const availabilities = new Set(
  "BackOrder Discontinued InStock InStoreOnly LimitedAvailability MadeToOrder OnlineOnly OutOfStock PreOrder PreSale Reserved SoldOut".split(" "),
);

const currencies = new Set(Intl.supportedValuesOf("currency"));

const isoDate = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-](\d{2}):?(\d{2}))?)?$/;

const maxExamples = 5;

function isNode(value: Json | undefined): value is Node {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function listOf(value: Json | undefined): Json[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function isReference(node: Node) {
  return Object.keys(node).every((key) => key === "@id");
}

function nodesOf(value: Json | undefined) {
  return listOf(value).filter((item): item is Node => isNode(item) && !isReference(item));
}

function filled(value: Json | undefined): boolean {
  if (typeof value === "string") return value.trim() !== "";
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.some(filled);
  return isNode(value);
}

function textOf(value: Json | undefined) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

function typeName(type: string) {
  return type.trim().replace(/^.*[/:#]/, "");
}

function typesOf(node: Node) {
  return listOf(node["@type"]).flatMap((type) => (typeof type === "string" && type.trim() ? [typeName(type)] : []));
}

function realDate(text: string) {
  const match = isoDate.exec(text);
  if (!match) return false;
  const [, year, month, day, hour, minute, second, offsetHour, offsetMinute] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const within = (value: string | undefined, max: number) => value === undefined || Number(value) <= max;
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === Number(month) - 1 &&
    date.getUTCDate() === Number(day) &&
    within(hour, 23) &&
    within(minute, 59) &&
    within(second, 59) &&
    within(offsetHour, 14) &&
    within(offsetMinute, 59)
  );
}

function wholeNumber(value: Json, min: number) {
  const text = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  return /^\d+$/.test(text) && Number(text) >= min;
}

function decimal(value: Json) {
  if (typeof value === "number") return Number.isFinite(value);
  return typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim());
}

function valid(rule: Rule, value: Json) {
  if (rule === "price") return decimal(value) && !String(value).trim().startsWith("-");
  if (rule === "number") return decimal(value);
  if (rule === "count") return wholeNumber(value, 1);
  if (rule === "position") return wholeNumber(value, 1);
  if (typeof value !== "string") return false;
  if (rule === "currency") return currencies.has(value.trim());
  if (rule === "availability") return availabilities.has(value.trim().replace(/^https?:\/\/(?:www\.)?schema\.org\//i, ""));
  return realDate(value.trim());
}

function shown(value: Json) {
  const text = JSON.stringify(value) ?? "";
  return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

function checkValue(check: Check, value: Json | undefined, path: string, rule: Rule) {
  if (value === undefined || value === null) return true;
  const bad = listOf(value).find((item) => !valid(rule, item));
  if (bad === undefined) return true;
  const kind: ValueKind = rule === "count" || rule === "position" ? "number" : rule;
  if (!check.values.has(path)) check.values.set(path, { kind, example: `${path}: ${shown(bad)}` });
  return false;
}

function need(check: Check, node: Node, key: string, path: string, rule?: Rule) {
  const value = node[key];
  if (!filled(value)) check.missing.add(path);
  else if (rule) checkValue(check, value, path, rule);
}

function recommend(check: Check, node: Node, key: string, path: string, rule?: Rule) {
  const value = node[key];
  if (!filled(value)) check.recommended.add(path);
  else if (rule) checkValue(check, value, path, rule);
}

function offerRules(check: Check, offer: Node) {
  if (typesOf(offer).includes("AggregateOffer")) {
    need(check, offer, "lowPrice", "offers.lowPrice", "price");
    need(check, offer, "priceCurrency", "offers.priceCurrency", "currency");
    recommend(check, offer, "highPrice", "offers.highPrice", "price");
    recommend(check, offer, "offerCount", "offers.offerCount", "count");
    return;
  }
  const specification = nodesOf(offer.priceSpecification)[0] ?? {};
  const price = filled(offer.price) ? offer.price : specification.price;
  const currency = filled(offer.priceCurrency) ? offer.priceCurrency : specification.priceCurrency;
  if (!filled(price)) check.missing.add("offers.price");
  else checkValue(check, price, "offers.price", "price");
  if (!filled(currency)) check.recommended.add("offers.priceCurrency");
  else checkValue(check, currency, "offers.priceCurrency", "currency");
  recommend(check, offer, "availability", "offers.availability", "availability");
  const until = offer.priceValidUntil;
  if (filled(until) && checkValue(check, until, "offers.priceValidUntil", "date") && typeof until === "string" && until.trim().slice(0, 10) < check.today) {
    check.expired = until.trim();
  }
}

function ratingRules(check: Check, rating: Node, path: string) {
  need(check, rating, "ratingValue", `${path}.ratingValue`, "number");
  if (!filled(rating.ratingCount) && !filled(rating.reviewCount)) check.oneOf.push([`${path}.ratingCount`, `${path}.reviewCount`]);
  checkValue(check, rating.ratingCount, `${path}.ratingCount`, "count");
  checkValue(check, rating.reviewCount, `${path}.reviewCount`, "count");
  checkValue(check, rating.bestRating, `${path}.bestRating`, "number");
  checkValue(check, rating.worstRating, `${path}.worstRating`, "number");
}

function reviewRules(check: Check, review: Node) {
  if (!filled(review.author)) check.missing.add("review.author");
  else if (nodesOf(review.author).some((author) => !textOf(author.name))) check.missing.add("review.author.name");
  if (!filled(review.reviewRating)) check.missing.add("review.reviewRating");
  for (const rating of nodesOf(review.reviewRating)) need(check, rating, "ratingValue", "review.reviewRating.ratingValue", "number");
  recommend(check, review, "datePublished", "review.datePublished", "date");
}

function productRules(check: Check, node: Node) {
  if (!textOf(node.name)) check.missing.add("name");
  if (!filled(node.offers) && !filled(node.review) && !filled(node.aggregateRating)) check.oneOf.push(["offers", "review", "aggregateRating"]);
  for (const offer of nodesOf(node.offers)) offerRules(check, offer);
  for (const rating of nodesOf(node.aggregateRating)) ratingRules(check, rating, "aggregateRating");
  for (const review of nodesOf(node.review)) reviewRules(check, review);
  if (!filled(node.image)) check.recommended.add("image");
}

function faqRules(check: Check, node: Node) {
  check.faq = true;
  if (!filled(node.mainEntity)) check.missing.add("mainEntity");
  for (const question of nodesOf(node.mainEntity)) {
    if (!textOf(question.name)) check.missing.add("mainEntity.name");
    const answers = nodesOf(question.acceptedAnswer);
    if (answers.length === 0) check.missing.add("mainEntity.acceptedAnswer");
    else if (answers.some((answer) => !textOf(answer.text))) check.missing.add("mainEntity.acceptedAnswer.text");
  }
}

function articleRules(check: Check, node: Node) {
  for (const key of ["headline", "image"]) recommend(check, node, key, key);
  recommend(check, node, "datePublished", "datePublished", "date");
  recommend(check, node, "dateModified", "dateModified", "date");
  recommend(check, node, "author", "author");
  if (nodesOf(node.author).some((author) => !textOf(author.name))) check.recommended.add("author.name");
}

function breadcrumbRules(check: Check, node: Node) {
  if (!filled(node.itemListElement)) check.missing.add("itemListElement");
  const items = nodesOf(node.itemListElement);
  items.forEach((item, index) => {
    need(check, item, "position", "itemListElement.position", "position");
    const thing = nodesOf(item.item)[0];
    if (!textOf(item.name) && !(thing && textOf(thing.name))) check.missing.add("itemListElement.name");
    if (index < items.length - 1 && !filled(item.item)) check.missing.add("itemListElement.item");
  });
}

function organizationRules(check: Check, node: Node) {
  for (const key of ["name", "url", "logo"]) recommend(check, node, key, key);
}

function localBusinessRules(check: Check, node: Node) {
  if (!textOf(node.name)) check.missing.add("name");
  need(check, node, "address", "address");
  for (const address of nodesOf(node.address)) {
    for (const key of ["streetAddress", "addressLocality", "addressCountry"]) recommend(check, address, key, `address.${key}`);
  }
  for (const key of ["telephone", "url"]) recommend(check, node, key, key);
  recommend(check, node, "geo", "geo");
  for (const geo of nodesOf(node.geo)) {
    recommend(check, geo, "latitude", "geo.latitude", "number");
    recommend(check, geo, "longitude", "geo.longitude", "number");
  }
  if (!filled(node.openingHoursSpecification) && !filled(node.openingHours)) check.recommended.add("openingHoursSpecification");
}

function eventRules(check: Check, node: Node) {
  if (!textOf(node.name)) check.missing.add("name");
  need(check, node, "startDate", "startDate", "date");
  if (!filled(node.location)) check.missing.add("location");
  for (const location of listOf(node.location)) {
    if (!isNode(location)) check.missing.add("location.address");
    else if (isReference(location)) continue;
    else if (typesOf(location).includes("VirtualLocation")) need(check, location, "url", "location.url");
    else need(check, location, "address", "location.address");
  }
  for (const key of ["description", "image", "offers", "organizer", "performer", "eventStatus"]) recommend(check, node, key, key);
  recommend(check, node, "endDate", "endDate", "date");
}

const families: { types: Set<string>; rules: (check: Check, node: Node) => void }[] = [
  { types: productTypes, rules: productRules },
  { types: new Set(["FAQPage"]), rules: faqRules },
  { types: articleTypes, rules: articleRules },
  { types: new Set(["BreadcrumbList"]), rules: breadcrumbRules },
  { types: localBusinessTypes, rules: localBusinessRules },
  { types: organizationTypes, rules: organizationRules },
  { types: eventTypes, rules: eventRules },
];

function itemsOf(value: Json, items: Node[]) {
  if (Array.isArray(value)) {
    for (const item of value) itemsOf(item, items);
    return;
  }
  if (!isNode(value)) return;
  if (value["@graph"] !== undefined) itemsOf(value["@graph"], items);
  const types = typesOf(value);
  if (types.length > 0) items.push(value);
  const questions = types.includes("FAQPage") || types.includes("QAPage");
  for (const entity of [...(questions ? [] : nodesOf(value.mainEntity)), ...nodesOf(value.breadcrumb)]) itemsOf(entity, items);
}

function hasContext(root: Json) {
  return isNode(root) && (JSON.stringify(root["@context"] ?? "") ?? "").toLowerCase().includes("schema.org");
}

function nameOf(node: Node) {
  const name = textOf(node.name) || textOf(node.headline);
  return name.length > 60 ? `${name.slice(0, 60)}…` : name;
}

function itemFindings(node: Node, today: string): { findings: Finding[]; checked: string[]; unchecked: string[] } {
  const types = typesOf(node);
  const matched = families.filter((family) => types.some((type) => family.types.has(type)));
  const usable = matched.some((family) => family.types === localBusinessTypes) ? matched.filter((family) => family.types !== organizationTypes) : matched;
  if (usable.length === 0) return { findings: [], checked: [], unchecked: types };
  const check: Check = { missing: new Set(), oneOf: [], recommended: new Set(), values: new Map(), expired: null, faq: false, today };
  for (const family of usable) family.rules(check, node);
  const type = types.find((name) => usable.some((family) => family.types.has(name))) ?? types[0];
  const label = { other: type, text: nameOf(node) };
  const findings: Finding[] = [];
  if (check.missing.size > 0) findings.push({ id: "jsonLdMissing", severity: "error", ...label, count: check.missing.size, items: [...check.missing] });
  for (const options of check.oneOf) findings.push({ id: "jsonLdOneOf", severity: "error", ...label, items: options });
  if (check.values.size > 0) {
    const values = [...check.values.values()];
    findings.push({
      id: "jsonLdValues",
      severity: "error",
      ...label,
      count: values.length,
      kinds: [...new Set(values.map((value) => value.kind))],
      examples: values.slice(0, maxExamples).map((value) => value.example),
    });
  }
  if (check.expired) findings.push({ id: "jsonLdExpired", severity: "warning", ...label, items: [check.expired] });
  if (check.recommended.size > 0) {
    findings.push({ id: "jsonLdRecommended", severity: "warning", ...label, count: check.recommended.size, items: [...check.recommended] });
  }
  if (check.faq) findings.push({ id: "jsonLdFaq", severity: "info", ...label });
  const passed = !findings.some((finding) => finding.severity === "error");
  return { findings, checked: passed ? [type] : [], unchecked: [] };
}

export function structuredFindings(blocks: string[], today: string): Finding[] {
  const parsed = blocks.flatMap((block, index) => (block.trim() ? [{ number: index + 1, result: formatJson(block, "none") }] : []));
  if (parsed.length === 0) return [{ id: "jsonLdNone", severity: "info" }];
  const findings: Finding[] = [];
  const passed: string[] = [];
  const unchecked: string[] = [];
  for (const { number, result } of parsed) {
    if (!result.valid) {
      findings.push({ id: "jsonLdInvalid", severity: "error", count: number, json: result.error });
      continue;
    }
    const json = JSON.parse(result.text) as Json;
    if (!listOf(json).every(hasContext)) findings.push({ id: "jsonLdContext", severity: "error", count: number });
    const items: Node[] = [];
    itemsOf(json, items);
    if (items.length === 0) findings.push({ id: "jsonLdNoType", severity: "error", count: number });
    for (const item of items) {
      const result = itemFindings(item, today);
      findings.push(...result.findings);
      passed.push(...result.checked);
      unchecked.push(...result.unchecked);
    }
  }
  if (passed.length > 0) findings.push({ id: "jsonLdGood", severity: "ok", count: new Set(passed).size, items: [...new Set(passed)] });
  if (unchecked.length > 0) findings.push({ id: "jsonLdOther", severity: "info", count: new Set(unchecked).size, items: [...new Set(unchecked)] });
  return findings;
}
