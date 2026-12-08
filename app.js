"use strict";

const typeLabels = { income: "کمک دریافتی", expense: "مصرف", pledge: "وعدهٔ کمک", in_kind: "کمک غیرنقدی" };
const digits = new Intl.NumberFormat("fa-AF", { numberingSystem: "arabext" });
const solar = new Intl.DateTimeFormat("fa-AF-u-ca-persian", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const money = amount => digits.format(amount) + " افغانی";
const dateLabel = date => solar.format(new Date(date + "T00:00:00Z"));
const find = id => document.getElementById(id);
let site;

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function totalsFor(records, opening) {
  const totals = { income: 0, expense: 0, pledge: 0, in_kind: 0 };
  const categories = new Map();
  for (const row of records) {
    totals[row.kind] += row.amount;
    if (row.kind === "expense") categories.set(row.label, (categories.get(row.label) ?? 0) + row.amount);
  }
  return {
    totals,
    categories: [...categories].sort((a, b) => b[1] - a[1]),
    closing: opening + totals.income - totals.expense
  };
}

function ledgerFor(report) {
  if (!report) return { opening: 0, records: site.ledger };
  return {
    opening: totalsFor(site.ledger.filter(row => row.date < report.start_date), 0).closing,
    records: site.ledger.filter(row => row.date >= report.start_date && row.date <= report.end_date)
  };
}

function dashboard() {
  const report = site.reports.find(row => row.id === find("period").value);
  const { opening, records } = ledgerFor(report);
  const { totals, categories, closing } = totalsFor(records, opening);
  const values = {
    received: totals.income, spent: totals.expense, pledged: totals.pledge,
    balance: closing, opening, "flow-in": totals.income, "flow-out": totals.expense, closing
  };
  for (const [id, amount] of Object.entries(values)) find(id).textContent = money(amount);
  const expenses = categories.map(([category, amount]) => {
    const item = element("li");
    const caption = element("div", undefined, "bar-caption");
    const progress = element("progress");
    progress.max = totals.expense;
    progress.value = amount;
    progress.setAttribute("aria-hidden", "true");
    caption.append(element("span", category), element("strong", money(amount)));
    item.append(caption, progress);
    return item;
  });
  find("expenses").replaceChildren(...(expenses.length ? expenses : [element("li", "در این دوره مصرفی ثبت نشده است.")]));
  const ledgerRows = records.slice().reverse().map(record => {
    const row = element("tr");
    for (const value of [dateLabel(record.date), record.label, typeLabels[record.kind], record.kind === "in_kind" ? "—" : money(record.amount)]) {
      row.append(element("td", value));
    }
    return row;
  });
  if (!ledgerRows.length) {
    const row = element("tr");
    const cell = element("td", "در این دوره ثبت مالی وجود ندارد.");
    cell.colSpan = 4;
    row.append(cell);
    ledgerRows.push(row);
  }
  find("ledger-rows").replaceChildren(...ledgerRows);
}

function showReport(report) {
  const { totals, closing } = totalsFor(report.ledger, report.opening);
  find("report-title").textContent = report.title;
  find("report-description").textContent = report.body;
  find("report-period").textContent = dateLabel(report.start_date) + " تا " + dateLabel(report.end_date);
  const figures = [
    ["ماندهٔ آغاز دوره", report.opening],
    ["کمک نقدی دریافت‌شده", totals.income],
    ["مصارف پرداخت‌شده", totals.expense],
    ["ماندهٔ پایان دوره", closing],
    ["وعدهٔ کمک ثبت‌شده در دوره", totals.pledge]
  ];
  find("report-figures").replaceChildren(...figures.map(([label, amount]) => {
    const line = element("div");
    line.append(element("dt", label), element("dd", money(amount)));
    return line;
  }));
  find("report-dialog").showModal();
}

function downloadCsv(report) {
  const headings = ["وضعیت داده", "تاریخ میلادی", "شرح", "نوع", "مبلغ به افغانی"];
  const rows = report.ledger.map(row => ["نمونه", row.date, row.label, typeLabels[row.kind], row.kind === "in_kind" ? "" : row.amount]);
  const quote = cell => {
    const text = String(cell);
    const safe = /^[\s]*[=+\-@]|^[\t\r\n]/u.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const csv = "\ufeff" + [headings, ...rows].map(row => row.map(quote).join(",")).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = element("a");
  link.href = url;
  link.download = "talkhak-sample-finance-" + report.start_date + ".csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function externalLink(label, url) {
  const link = element("a", label);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function portrait(person) {
  const frame = element("span", undefined, "portrait");
  frame.setAttribute("aria-hidden", "true");
  frame.textContent = person.anonymous ? "♥" : person.name.split(/\s+/).slice(0, 2).map(word => word[0]).join(" ");
  if (person.portrait) {
    const image = element("img");
    image.alt = "";
    image.loading = "lazy";
    image.src = new URL(person.portrait, schoolOrigin).href;
    image.addEventListener("error", () => image.remove());
    frame.append(image);
  }
  return frame;
}

function telephone(person) {
  if (!person.phone) return element("span", "شماره در دست بررسی است", "note");
  const phone = element("a", person.phone, "phone");
  phone.dir = "ltr";
  phone.href = "tel:" + person.phone;
  return phone;
}

function showProfile(person) {
  const name = element("h2", person.name);
  name.id = "profile-name";
  const content = find("profile-content");
  content.replaceChildren(portrait(person), name);
  const details = [person.role, person.location].filter(Boolean).join(" · ");
  if (details) content.append(element("p", details, "profile-role"));
  if (person.date) content.append(element("p", "آخرین همکاری در " + dateLabel(person.date)));
  if (person.contribution) content.append(element("p", person.contribution));
  if (person.reported) {
    const gift = element("div", undefined, "profile-gift");
    gift.append(element("span", "سهم یادشده در نشرات پروژه"), element("strong", person.reported));
    content.append(gift);
  }
  if (person.received != null) content.append(element("p", "مجموع دریافتی ثبت‌شده در دفتر نمونه " + money(person.received)));
  if (person.collector) content.append(telephone(person));
  if (person.sources?.length) {
    const sources = element("div", undefined, "profile-sources");
    person.sources.forEach((url, index) => sources.append(externalLink("نشر فیسبوک " + digits.format(index + 1), url)));
    content.append(sources);
  }
  find("profile-dialog").showModal();
  find("profile-dialog").scrollTop = 0;
}

function renderContacts() {
  const selected = find("country").value;
  const cards = [];
  for (const location of [...find("country").options].slice(1).map(option => option.value)) {
    if (selected && selected !== location) continue;
    const card = element("article", undefined, "country-card");
    card.append(element("h3", location));
    for (const person of site.supporters.filter(row => row.collector && row.location === location)) {
      const line = element("div", undefined, "contact-row");
      const name = element("button", person.name, "contact-name");
      name.type = "button";
      name.addEventListener("click", () => showProfile(person));
      line.append(name, telephone(person));
      card.append(line);
    }
    cards.push(card);
  }
  find("contact-grid").replaceChildren(...(cards.length ? cards : [element("p", "هنوز نماینده‌ای معرفی نشده است.")]));
}

let visiblePeople = 9;
const normalize = value => value.toLowerCase().replaceAll("ي", "ی").replaceAll("ك", "ک").replace(/[\s\u200c\u064b-\u065f]/g, "");
const afghanistan = "افغانستان";
const provinces = {
  "دایکندی": ["سنگ‌تخت", "دیو روس", "خدیر", "سنگچیلک", "خلبرگ", "شیخمیران"],
  "بامیان": ["یکاولنگ"], "پروان": ["شیخ‌علی"], "کابل": [], "بغلان": [], "هرات": []
};
const countries = ["آلمان", "استرالیا", "امریکا", "ایران", "بلژیک", "ترکیه", "تاجکستان", "سویدن", "سویس"];
const alphabet = (a, b) => a.localeCompare(b, "fa");
const unknownPlace = "محل نامشخص";
function personArea(person) {
  const place = person.location || "";
  const country = countries.find(name => normalize(place).includes(normalize(name)));
  if (country) return { country, province: "", place };
  const province = Object.keys(provinces).find(name => normalize(place).includes(normalize(name)))
    || Object.keys(provinces).find(name => provinces[name].some(area => normalize(place).includes(normalize(area))));
  return { country: province || place === afghanistan ? afghanistan : unknownPlace, province: province || "", place };
}

function personAmount(person) {
  const reported = (person.reported || (person.anonymous ? person.contribution : "") || "")
    .split("از کمک مشترک")[0]
    .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/[٬,]/g, "").replace(/٫/g, ".").replace(/دلار/g, "دالر")
    .replace(/(\d+)\s*میلیون\s*و\s*(\d+)\s*هزار/g, (_, millions, thousands) => String(+millions * 1000000 + +thousands * 1000));
  const amounts = [...reported.matchAll(/(\d+(?:\.\d+)?)\s*(میلیون|هزار)?\s*(افغانی|تومان|یورو|دالر(?:\s+(?:استرالیایی|امریکایی|کانادایی))?|کرون(?:\s+سویدن)?)/g)];
  if (!amounts.length && person.received > 0) return { currency: "افغانی", value: person.received };
  if (amounts.length !== 1) return null;
  const [, count, scale, currency] = amounts[0];
  const multiplier = scale === "میلیون" ? 1000000 : scale === "هزار" ? 1000 : 1;
  return { currency, value: Number(count) * multiplier };
}

function compareCountry(a, b) {
  const rank = country => country === afghanistan ? 0 : country === unknownPlace ? 2 : 1;
  return rank(a) - rank(b) || alphabet(a, b);
}

function provinceOptions(people) {
  const select = find("person-province");
  const places = people.map(personArea).filter(area => area.country === afghanistan);
  for (const province of [...new Set(places.map(area => area.province).filter(Boolean))].sort(alphabet)) {
    const group = element("optgroup");
    group.label = province;
    group.append(new Option("همهٔ " + province, "province:" + province));
    for (const place of [...new Set(places.filter(area => area.province === province && area.place !== province).map(area => area.place))].sort(alphabet)) {
      group.append(new Option(place, "place:" + place));
    }
    select.append(group);
  }
}

function renderPeople() {
  const term = normalize(find("person-search").value);
  const location = find("person-place").value;
  const sort = find("person-order");
  const showProvince = location === afghanistan;
  const provinceSort = sort.querySelector('option[value="province"]');
  if (!showProvince && sort.value === "province") sort.value = "country";
  provinceSort.disabled = provinceSort.hidden = !showProvince;
  find("province-control").hidden = !showProvince;
  const regionSelect = find("person-province");
  regionSelect.disabled = !showProvince;
  if (!showProvince) regionSelect.value = "";
  const region = regionSelect.value;
  const order = sort.value;
  const people = site.supporters.filter(person => !person.sample).map(person => ({
    person, ...personArea(person), amount: personAmount(person), date: person.date || ""
  })).filter(({person, country, province, place}) => (!location || country === location)
    && (!region || region === "province:" + province || region === "place:" + place)
    && normalize([person.name, person.role, place, province, country, person.contribution].join(" ")).includes(term));
  people.sort((a, b) => {
    let result = 0;
    if (order === "country") result = compareCountry(a.country, b.country);
    if (order === "province") result = compareCountry(a.country, b.country) || Number(!a.province) - Number(!b.province) || alphabet(a.province, b.province);
    if (order === "date") result = b.date.localeCompare(a.date);
    if (order === "amount") {
      result = Number(!a.amount) - Number(!b.amount);
      if (a.amount && b.amount) result = alphabet(a.amount.currency, b.amount.currency) || b.amount.value - a.amount.value;
    }
    return result || alphabet(a.person.name, b.person.name);
  });
  const note = find("directory-note");
  const dated = people.filter(row => row.date).length;
  note.textContent = order === "amount" ? "مبالغ در هر واحد پول از بیشترین به کمترین مرتب شده‌اند. موارد بدون مبلغ مشخص یا دارای چند مبلغ در پایان می‌آیند."
    : order === "date" && people.length ? (dated ? "تازه‌ترین همکاری‌ها در آغاز و موارد بدون تاریخ در پایان فهرست‌اند." : "برای این حامیان هنوز تاریخ همکاری ثبت نشده است. نام‌ها به ترتیب الفبا آمده‌اند.") : "";
  note.hidden = !note.textContent;
  const cards = people.slice(0, visiblePeople).map(({person}) => {
    const item = element("li");
    const button = element("button", undefined, "person-card");
    button.type = "button";
    button.setAttribute("aria-haspopup", "dialog");
    const text = element("span", undefined, "person-summary");
    text.append(element("strong", person.name), element("span", [person.role, person.location].filter(Boolean).join(" · ")));
    const amount = person.reported || (person.anonymous ? person.contribution : "") || (person.received != null ? money(person.received) : "");
    if (amount) text.append(element("span", amount, "person-gift"));
    if (person.date && order === "date") text.append(element("span", dateLabel(person.date)));
    text.append(element("span", "جزئیات همکاری", "profile-link"));
    button.append(portrait(person), text);
    button.addEventListener("click", () => showProfile(person));
    item.append(button);
    if (person.sources?.length) {
      const link = externalLink("دیدن پست در فیسبوک", person.sources[0]);
      link.className = "person-post profile-link";
      link.setAttribute("aria-label", "دیدن پست " + person.name + " در فیسبوک");
      item.append(link);
    }
    return item;
  });
  find("people-count").textContent = digits.format(people.length) + " مورد در فهرست";
  find("supporter-list").replaceChildren(...(cards.length ? cards : [element("li", "موردی پیدا نشد.")]));
  find("more-people").hidden = people.length <= visiblePeople;
}

function directory() {
  const locations = people => [...new Set(people.map(person => person.location).filter(Boolean))].sort((a,b) => a.localeCompare(b, "fa"));
  for (const place of locations(site.supporters.filter(row => row.collector)).sort(compareCountry)) find("country").add(new Option(place, place));
  const people = site.supporters.filter(row => !row.sample);
  for (const place of [...new Set(people.map(person => personArea(person).country))].sort(compareCountry)) find("person-place").add(new Option(place, place));
  provinceOptions(people);
  find("country").addEventListener("change", renderContacts);
  const filter = () => { visiblePeople = 9; renderPeople(); };
  find("person-search").addEventListener("input", filter);
  find("person-place").addEventListener("change", filter);
  find("person-order").addEventListener("change", filter);
  find("person-province").addEventListener("change", filter);
  find("more-people").addEventListener("click", () => {
    const firstNew = visiblePeople;
    visiblePeople += 12;
    renderPeople();
    find("supporter-list").children[firstNew]?.querySelector("button")?.focus();
  });
  renderContacts();
  renderPeople();
}

function showContent() {
  const updates = site.announcements.map(update => {
    const card = element("article");
    const meta = element("div", undefined, "item-meta");
    const timestamp = element("time", dateLabel(update.date));
    timestamp.dateTime = update.date;
    meta.append(element("span", update.category), timestamp);
    card.append(meta, element("h3", update.title), element("p", update.body));
    return card;
  });
  find("announcement-list").replaceChildren(...(updates.length ? updates : [element("p", "هنوز اطلاعیه‌ای نشر نشده است.")]));

  directory();

  const reports = site.reports.map(report => {
    const card = element("article");
    const detail = element("div");
    detail.append(element("h3", report.title), element("p", dateLabel(report.start_date) + " تا " + dateLabel(report.end_date)));
    const actions = element("div", undefined, "report-actions");
    const read = element("button", "دیدن گزارش", "button outline-button");
    const csv = element("button", "دریافت جدول مالی (CSV)", "text-button");
    read.addEventListener("click", () => showReport(report));
    csv.addEventListener("click", () => downloadCsv(report));
    actions.append(read, csv);
    card.append(detail, actions);
    find("period").add(new Option(report.title, report.id));
    return card;
  });
  find("report-list").replaceChildren(...(reports.length ? reports : [element("p", "هنوز گزارشی نشر نشده است.")]));
  dashboard();
}

find("period").addEventListener("change", () => { if (site) dashboard(); });
find("print-report").addEventListener("click", () => window.print());
const schoolOrigin = "https://talkhak-school-office.vercel.app";
async function loadPublicData() {
  const origins = location.origin === schoolOrigin || location.hostname.endsWith(".github.io")
    ? [schoolOrigin] : [location.origin, schoolOrigin];
  for (const origin of origins) {
    try {
      const response = await fetch(origin + "/api/public", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) continue;
      const data = await response.json();
      if (Array.isArray(data.supporters)) return data;
    } catch {
      // A hosting proxy can return an HTML challenge instead of JSON.
    }
  }
  throw new Error("Public data unavailable");
}

loadPublicData()
  .then(data => {
    site = data;
    showContent();
  })
  .catch(() => {
    const message = "اطلاعات بارگیری نشد. صفحه را تازه کنید.";
    find("announcement-list").replaceChildren(element("p", message));
    find("people-count").textContent = message;
    find("contact-grid").replaceChildren(element("p", message));
    if (location.origin !== schoolOrigin) {
      find("people-count").append(" ", externalLink("دیدن فهرست در وب‌سایت مکتب", "https://salikkamal.github.io/talkhak-school/#supporters"));
    }
  });
