// Split previews or a complete, normalized CSV returned by the worker.
// The normalized format always uses commas, including when the upload uses semicolons.
export function rowsOf(text, original) {
  const first = text.split(/[\r\n]/, 1)[0];
  const delimiter =
    original && !first.includes(",") && first.includes(";") ? ";" : ",";
  const lines = [];
  let row = [],
    value = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (text[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && !value) quoted = true;
    else if (ch === delimiter) {
      row.push(value);
      value = "";
    } else if (ch === "\r" || ch === "\n") {
      lines.push([...row, value]);
      value = "";
      row = [];
      if (ch === "\r" && text[i + 1] === "\n") i++;
    } else value += ch;
  }
  if (row.length || value || text.endsWith('"')) lines.push([...row, value]);
  return lines;
}

export function ordersSample() {
  const text =
    [
      "Order,City,Units,Revenue",
      "A101,Chennai,4,1200",
      "A102, Delhi,5,1550",
      "A103,Pune,3,940",
      "A104,Mumbai,7,2110",
      "A105,,4,1170",
      "A106,Kochi,6,1860",
      "A107,Pune,5,1570",
      "A108,Delhi,3,980",
      "A109, Chennai,6,3250",
      "A110,Mumbai,2,620",
      "A111,Kochi,4,1190",
      "A112,Delhi,5,1520",
      "A113,Pune,,925",
      "A114,Chennai,6,1780",
      "A115,Mumbai,5,1540",
      "A116,Kochi,4,1200",
      "",
      "A102,Delhi,5,1550",
      "A107,Pune,5,1570",
    ].join("\n") + "\n";
  return new File([text], "orders.csv", { type: "text/csv" });
}

function numeric(value) {
  if (!value || !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value))
    return null;
  const number = Number(value);
  // Preserve long identifiers as strings rather than comparing rounded values.
  return Number.isFinite(number) && Math.abs(number) <= Number.MAX_SAFE_INTEGER
    ? number
    : null;
}

export function dataset(text) {
  const rows = rowsOf(text, false);
  const header = rows.shift() || [];
  if (!header.length || rows.some((r) => r.length !== header.length))
    throw Error("The processed file is not a rectangular CSV.");
  const columns = header.map((name, i) => {
    let missing = 0,
      numbers = 0;
    for (const row of rows) {
      if (!row[i]) missing++;
      else if (numeric(row[i]) !== null) numbers++;
    }
    return { name, missing, numbers };
  });
  const numericColumn = columns.findLastIndex(
    (c) => c.numbers > 0 && c.numbers === rows.length - c.missing,
  );
  return {
    rows,
    header,
    columns,
    defaultIndex:
      numericColumn < 0
        ? Math.max(
            0,
            columns.findLastIndex((c) => c.numbers > 0),
          )
        : numericColumn,
  };
}

function quantile(sorted, p) {
  const at = (sorted.length - 1) * p;
  const low = Math.floor(at);
  return sorted[low] + (sorted[Math.ceil(at)] - sorted[low]) * (at - low);
}

export function profile(data, column) {
  const values = data.rows.map((row) => numeric(row[column]));
  const sorted = values.filter((v) => v !== null).sort((a, b) => a - b);
  let range = null;
  if (sorted.length >= 4) {
    const q1 = quantile(sorted, 0.25),
      q3 = quantile(sorted, 0.75),
      margin = (q3 - q1) * 1.5;
    range = [q1 - margin, q3 + margin];
  }
  return {
    values,
    range,
    count: sorted.length,
    min: sorted[0],
    max: sorted.at(-1),
  };
}

export function inspectRows(data, field, rules, approvals = new Set()) {
  const passed = [],
    flagged = [],
    all = [];
  const { column, required, unusual, min, max } = rules;
  const label = data.header[column].slice(0, 80);
  const checkNumeric = min !== "" || max !== "";
  data.rows.forEach((row, index) => {
    const reasons = [];
    if (required && row.includes("")) {
      const names = data.header.filter((_, i) => row[i] === "");
      reasons.push(
        "Missing " +
          names
            .slice(0, 3)
            .map((name) => name.slice(0, 60))
            .join(", ") +
          (names.length > 3 ? " and " + (names.length - 3) + " more" : ""),
      );
    }
    const v = field.values[index];
    if (
      unusual &&
      field.range &&
      v !== null &&
      (v < field.range[0] || v > field.range[1])
    ) {
      reasons.push(label + " outlier");
    }
    if (
      checkNumeric &&
      (v === null ||
        (min !== "" && v < Number(min)) ||
        (max !== "" && v > Number(max)))
    ) {
      reasons.push(
        v === null
          ? "Expected a number in " + label
          : label + " outside limits",
      );
    }
    const approved = reasons.length > 0 && approvals.has(index);
    const record = { index, row, reasons, approved };
    (reasons.length && !approved ? flagged : passed).push(record);
    all.push(record);
  });
  return { passed, flagged, all };
}

function quote(field) {
  return /[",\r\n]/.test(field)
    ? '"' + field.replaceAll('"', '""') + '"'
    : field;
}
export function asCsv(header, records) {
  return [header, ...records.map((r) => r.row)]
    .map((row) => row.map(quote).join(",") + "\r\n")
    .join("");
}
