const form = document.querySelector("#search-form");
const controls = document.querySelector("#search-controls");
const queryInput = document.querySelector("#query");
const stateFilter = document.querySelector("#state");
const statusFilter = document.querySelector("#status");
const clearFilters = document.querySelector("#clear-filters");
const resultsList = document.querySelector("#results");
const resultCount = document.querySelector("#result-count");
const emptyState = document.querySelector("#empty-state");
const emptyMessage = document.querySelector("#empty-message");
const clearResultFilters = document.querySelector("#clear-result-filters");
const showMore = document.querySelector("#show-more");
const cardTemplate = document.querySelector("#company-card");

const pageSize = 12;
const dateFormat = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC"
});
const capitalFormat = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0
});

let companies = [];
let query = "";
let matches = [];
let shown = 0;

function fillFilter(select, field) {
  const values = [...new Set(companies.map(company => company[field]).filter(Boolean))];
  values.sort((first, second) => first.localeCompare(second, "en-IN"));
  for (const value of values) select.add(new Option(value, value));
}

function makeCard({ company, reason, matchedField }) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  for (const element of card.querySelectorAll("[data-field]")) {
    element.textContent = company[element.dataset.field];
  }
  card.querySelector(".status").dataset.status = company.status;
  card.querySelector('[data-field="incorporated"]').textContent = dateFormat.format(new Date(company.incorporated));
  card.querySelector('[data-field="paid_up_capital_inr"]').textContent = capitalFormat.format(Number(company.paid_up_capital_inr));

  const notes = [];
  if (reason === "Spelling match") notes.push("Possible spelling correction");
  if (matchedField === "old_name") notes.push(`Matched former name ${company.old_name}`);
  if (notes.length) {
    const note = card.querySelector(".match-note");
    note.textContent = notes.join(" · ");
    note.hidden = false;
  }
  return card;
}

function addPage(moveFocus = false) {
  const cards = matches.slice(shown, shown + pageSize).map(makeCard);
  resultsList.append(...cards);
  shown += cards.length;

  const total = matches.length;
  const count = `${total} ${total === 1 ? "company" : "companies"} found`;
  resultCount.textContent = shown < total ? `${count} · Showing ${shown}` : count;
  if (moveFocus) cards[0]?.focus();
  showMore.hidden = shown >= total;
}

function updateResults() {
  const state = stateFilter.value;
  const status = statusFilter.value;
  const hasFilters = Boolean(state || status);
  const validQuery = cleanCompanyText(query) !== "";
  const filtered = hasFilters ? companies.filter(company =>
    (!state || company.state === state) && (!status || company.status === status)
  ) : companies;

  matches = [];
  if (validQuery) {
    matches = searchCompanies(filtered, query);
  } else if (!query && hasFilters) {
    matches = filtered.map(company => ({ company }));
  }

  clearFilters.disabled = !hasFilters;
  emptyState.hidden = matches.length > 0;
  clearResultFilters.hidden = true;
  shown = 0;
  resultsList.replaceChildren();

  if (validQuery || (!query && hasFilters)) {
    addPage();
  } else {
    resultCount.textContent = "";
    showMore.hidden = true;
  }
  if (matches.length) return;

  if (!validQuery && query) {
    emptyMessage.textContent = "Enter at least one letter or number, or try one of the example searches above.";
  } else if (!query && !hasFilters) {
    emptyMessage.textContent = "Enter a company name, former name, or CIN, or choose one of the example searches above.";
  } else {
    const unfilteredCount = hasFilters
      ? (query ? searchCompanies(companies, query).length : companies.length)
      : 0;
    if (unfilteredCount) {
      const label = unfilteredCount === 1 ? "company matches" : "companies match";
      emptyMessage.textContent = `${unfilteredCount} ${label} without filters. Clear the filters to see the results.`;
      clearResultFilters.hidden = false;
    } else {
      const characters = Array.from(query);
      const preview = characters.length > 60 ? `${characters.slice(0, 60).join("")}…` : query;
      emptyMessage.textContent = `No companies found for “${preview}”. Check the spelling, try fewer words, or enter the full CIN.`;
    }
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  if (queryInput.value.length > queryInput.maxLength) {
    queryInput.value = queryInput.value.slice(0, queryInput.maxLength);
  }
  query = queryInput.value.trim();
  updateResults();
});

queryInput.addEventListener("input", () => {
  if (query && !queryInput.value.trim()) {
    query = "";
    updateResults();
  }
});

for (const button of form.querySelectorAll("[data-example]")) {
  button.addEventListener("click", () => {
    queryInput.value = button.dataset.example;
    form.requestSubmit();
  });
}

stateFilter.addEventListener("change", updateResults);
statusFilter.addEventListener("change", updateResults);
function resetFilters() {
  stateFilter.value = "";
  statusFilter.value = "";
  stateFilter.focus();
  updateResults();
}
clearFilters.addEventListener("click", resetFilters);
clearResultFilters.addEventListener("click", resetFilters);
showMore.addEventListener("click", () => addPage(true));

async function loadCompanies() {
  try {
    const response = await fetch("companies.csv");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    // The supplied CSV has no quoted fields or embedded commas.
    const [header, ...rows] = (await response.text()).trim().split(/\r?\n/);
    const columns = header.split(",");
    companies = rows.map(row => Object.fromEntries(
      row.split(",").map((value, index) => [columns[index], value])
    ));

    fillFilter(stateFilter, "state");
    fillFilter(statusFilter, "status");
    updateResults();
    controls.disabled = false;
  } catch {
    resultCount.textContent = "Could not load company records.";
    emptyMessage.textContent = location.protocol === "file:"
      ? "Open this page through a local static server to load companies.csv."
      : "Check that companies.csv is beside index.html, then reload the page.";
    emptyState.hidden = false;
  }
}

loadCompanies();
