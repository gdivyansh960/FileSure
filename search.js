const companyMatchReasons = [
  "Exact company number", "Exact current name", "Exact old name",
  "Name starts with query", "All query words present", "Spelling match"
];

function cleanCompanyText(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function cleanCompanyName(text) {
  return cleanCompanyText(text).replace(/\b(?:pvt ltd|private limited)\b/g, " ")
    .replace(/ +/g, " ").trim();
}

function damerauLevenshtein(a, b) {
  const limit = a.length + b.length;
  const matrix = Array.from({ length: a.length + 2 }, () => Array(b.length + 2));
  matrix[0][0] = limit;
  for (let i = 0; i <= a.length; i++) {
    matrix[i + 1][0] = limit;
    matrix[i + 1][1] = i;
  }
  for (let j = 0; j <= b.length; j++) {
    matrix[0][j + 1] = limit;
    matrix[1][j + 1] = j;
  }

  // Remember earlier matches so swaps can combine with other edits.
  const lastRow = new Map();
  for (let i = 1; i <= a.length; i++) {
    let lastColumn = 0;
    for (let j = 1; j <= b.length; j++) {
      const row = lastRow.get(b[j - 1]) ?? 0;
      const column = lastColumn;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      if (cost === 0) lastColumn = j;
      matrix[i + 1][j + 1] = Math.min(
        matrix[i][j] + cost,
        matrix[i][j + 1] + 1,
        matrix[i + 1][j] + 1,
        matrix[row][column] + (i - row - 1) + 1 + (j - column - 1)
      );
    }
    lastRow.set(a[i - 1], i);
  }
  return matrix[a.length + 1][b.length + 1];
}

function spellingMatches(queryWords, nameWords) {
  if (queryWords.length > nameWords.length) return false;
  const choices = queryWords.map(word => {
    const allowed = word.length < 4 ? 0 : word.length < 8 ? 1 : 2;
    return nameWords.map(candidate => candidate === word || (
      allowed > 0 && Math.abs(candidate.length - word.length) <= allowed &&
      damerauLevenshtein(word, candidate) <= allowed
    ));
  });

  // Give each query word its own name word, moving earlier matches if needed.
  const assigned = Array(nameWords.length).fill(-1);
  function assign(word, seen) {
    return choices[word].some((matches, index) => {
      if (!matches || seen.has(index)) return false;
      seen.add(index);
      if (assigned[index] !== -1 && !assign(assigned[index], seen)) return false;
      assigned[index] = word;
      return true;
    });
  }
  return queryWords.every((_, index) => assign(index, new Set()));
}

// Return ranked results as { company, reason, matchedField }.
function searchCompanies(companies, query) {
  const number = cleanCompanyText(query).replace(/ /g, "");
  const name = cleanCompanyName(query);
  if (!name) return [];
  const queryWords = [...new Set(name.split(" "))];
  const results = companyMatchReasons.map(() => []);

  for (const company of companies) {
    const add = (rank, matchedField) => {
      results[rank].push({ company, matchedField, reason: companyMatchReasons[rank] });
    };

    if (cleanCompanyText(company.company_number).replace(/ /g, "") === number) {
      add(0, "company_number");
      continue;
    }

    const current = cleanCompanyName(company.name);
    const old = cleanCompanyName(company.old_name ?? "");
    if (current === name) {
      add(1, "name");
      continue;
    }
    if (old === name) {
      add(2, "old_name");
      continue;
    }

    const names = [["name", current], ["old_name", old]].filter(([, value]) => value);
    const checks = [
      value => value.startsWith(name),
      value => queryWords.every(word => value.split(" ").includes(word)),
      value => spellingMatches(queryWords, value.split(" "))
    ];
    for (const [index, check] of checks.entries()) {
      const match = names.find(([, value]) => check(value));
      if (!match) continue;
      add(index + 3, match[0]);
      break;
    }
  }
  return results.flat();
}
