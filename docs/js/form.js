import { fields, groups } from "./fields.js";

const SUFFIX = { percent: "%", age: "years" };

function defaultValue(field) {
  return String(field.default);
}

export function formatMoney(raw) {
  return raw.replace(/^-?\d+/, (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ","));
}

export function moneyFromUrl(raw) {
  if (/^-?(?:\d+\.?\d*|\.\d+)$/.test(raw)) return raw;
  const [coefficient, exponent] = String(Number(raw)).split("e");
  if (exponent === undefined) return coefficient;
  const negative = coefficient.startsWith("-");
  const [integer, fraction = ""] = (negative ? coefficient.slice(1) : coefficient).split(".");
  const digits = integer + fraction;
  const point = integer.length + Number(exponent);
  const decimal = point <= 0 ? `0.${"0".repeat(-point)}${digits}`
    : point >= digits.length ? digits + "0".repeat(point - digits.length)
    : `${digits.slice(0, point)}.${digits.slice(point)}`;
  return negative ? `-${decimal}` : decimal;
}

function rawValue(control, field) {
  const text = control.value.trim();
  return field.kind === "money" ? control.dataset.exactValue ?? text.replaceAll(",", "") : text;
}

function groupDigits(event) {
  const input = event.target;
  delete input.dataset.exactValue;
  delete input.dataset.annualValue;
  const text = input.value;
  if (event.inputType === "insertFromPaste" && input.dataset.invalidPaste) return;
  delete input.dataset.invalidPaste;
  const prefix = text.slice(0, input.selectionStart).replaceAll(",", "");
  const formatted = formatMoney(text.replaceAll(",", ""));
  if (text === formatted) return;
  input.value = formatted;
  let caret = 0;
  for (let i = 0; i < prefix.length; i++) {
    if (formatted[caret] === ",") caret++;
    caret++;
  }
  if (event.inputType === "deleteContentForward" && formatted[caret] === ",") caret++;
  input.setSelectionRange(caret, caret);
}

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null && value !== false) node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

function renderField(field, initial) {
  const inputId = `field-${field.id}`;
  const helpId = `${inputId}-help`;
  const errorId = `${inputId}-error`;
  const describedBy = [field.help && helpId, errorId].filter(Boolean).join(" ");

  let control;
  if (field.kind === "select") {
    control = el("select", { id: inputId, name: field.id, "aria-describedby": describedBy });
    for (const [value, text] of Object.entries(field.options)) {
      control.append(el("option", { value, selected: value === initial }, text));
    }
  } else {
    control = el("input", {
      id: inputId,
      name: field.id,
      type: field.kind === "money" ? "text" : "number",
      inputmode: field.kind === "age" ? "numeric" : "decimal",
      step: field.kind === "age" ? "1" : "any",
      min: field.min,
      max: field.max,
      value: field.kind === "money" ? formatMoney(initial) : initial,
      required: !field.optional,
      "aria-describedby": describedBy,
    });
    if (field.kind === "money") {
      control.addEventListener("paste", (event) => {
        const text = event.clipboardData.getData("text");
        if (text.includes(",") && !/^-?\d{1,3}(,\d{3})+(\.\d*)?$/.test(text)) {
          control.dataset.invalidPaste = "true";
        } else {
          delete control.dataset.invalidPaste;
        }
      });
      control.addEventListener("input", groupDigits);
    }
  }

  const box = el("div", { class: `input-box kind-${field.kind}` });
  if (field.kind === "money") box.append(el("span", { class: "affix currency-symbol", "aria-hidden": "true" }));
  box.append(control);
  if (SUFFIX[field.kind]) box.append(el("span", { class: "affix", "aria-hidden": "true" }, SUFFIX[field.kind]));

  return el(
    "div",
    { class: "field", "data-field": field.id },
    el("label", { for: inputId }, field.label),
    box,
    field.help ? el("p", { class: "help", id: helpId }, field.help) : "",
    el("p", { class: "error", id: errorId })
  );
}

export function initialValues(search = window.location.search) {
  const params = new URLSearchParams(search);
  return Object.fromEntries(
    fields.map((field) => {
      const raw = params.get(field.id);
      const valid = field.kind === "select" ? Object.hasOwn(field.options, raw) : raw !== null && raw !== "" && Number.isFinite(Number(raw));
      return [field.id, valid ? field.kind === "money" ? moneyFromUrl(raw) : raw : defaultValue(field)];
    })
  );
}

export function renderForm(form, values) {
  for (const group of groups) {
    const body = el("div", { class: "group-body" });
    if (group.description) body.append(el("p", { class: "group-description" }, group.description));
    body.append(...group.fields.map((field) => renderField(field, values[field.id])));

    if (group.collapsible) {
      form.append(
        el("details", { class: "group", "data-group": group.id, open: isSet(group, values) && "" },
          el("summary", {}, group.title), body)
      );
    } else {
      form.append(
        el("fieldset", { class: "group", "data-group": group.id }, el("legend", {}, group.title), body)
      );
    }
  }
  for (const id of new Set(fields.filter((field) => field.when).map((field) => field.when[0]))) {
    form.elements[id].addEventListener("input", () => setConditionalFields(form));
  }
  setConditionalFields(form);
}

function isSet(group, values) {
  return Boolean(group.openIfSet) && group.fields.some((field) => values[field.id] !== defaultValue(field));
}

function setConditionalFields(form) {
  for (const field of fields) {
    if (!field.when) continue;
    const [id, option] = field.when;
    const control = form.elements[field.id];
    control.disabled = form.elements[id].value !== option;
    control.closest(".field").hidden = control.disabled;
  }
}

export function restoreForm(form, values) {
  for (const field of fields) {
    const raw = values[field.id];
    form.elements[field.id].value = field.kind === "money" ? formatMoney(raw) : raw;
    delete form.elements[field.id].dataset.invalidPaste;
    delete form.elements[field.id].dataset.exactValue;
    delete form.elements[field.id].dataset.annualValue;
  }
  for (const group of groups) {
    if (isSet(group, values)) form.querySelector(`[data-group="${group.id}"]`).open = true;
  }
  setConditionalFields(form);
}

// Returns { values, errors } where errors maps field id to a message.
export function readForm(form) {
  const values = {};
  const errors = {};
  for (const field of fields) {
    const control = form.elements[field.id];
    if (control.disabled) continue;
    const raw = rawValue(control, field);
    if (field.kind === "select") {
      values[field.id] = raw;
      continue;
    }
    const invalidMoney = field.kind === "money" && (control.dataset.invalidPaste ||
      (control.value.trim() && (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(control.value.trim().replaceAll(",", "")) ||
        formatMoney(control.value.trim().replaceAll(",", "")) !== control.value.trim())));
    if (control.validity.badInput || invalidMoney) {
      errors[field.id] = "Enter a number";
      continue;
    }
    if (raw === "") {
      if (field.optional) values[field.id] = field.default;
      else errors[field.id] = "Enter a value";
      continue;
    }
    const value = Number(raw);
    if (!Number.isFinite(value)) errors[field.id] = "Enter a number";
    else if (field.kind === "age" && !Number.isInteger(value)) errors[field.id] = "Enter a whole number";
    else if (field.min !== undefined && value < field.min) errors[field.id] = `Enter ${field.min} or more`;
    else if (field.max !== undefined && value > field.max) errors[field.id] = `Enter ${field.max} or less`;
    values[field.id] = value;
  }
  for (const field of fields) {
    if (field.validate && !errors[field.id] && !(field.dependsOn || []).some((id) => errors[id])) {
      const message = field.validate(values[field.id], values);
      if (message) errors[field.id] = message;
    }
  }
  return { values, errors };
}

export function showErrors(form, errors, touched) {
  for (const field of fields) {
    const message = touched.has(field.id) ? errors[field.id] : undefined;
    const control = form.elements[field.id];
    if (message) control.setAttribute("aria-invalid", "true");
    else control.removeAttribute("aria-invalid");
    form.querySelector(`#field-${field.id}-error`).textContent = message ?? "";
  }
}

export function setCurrencySymbol(form, symbol) {
  for (const node of form.querySelectorAll(".currency-symbol")) node.textContent = symbol;
}

// Keep only non-default values so shared links stay short.
export function syncUrl(form) {
  const params = new URLSearchParams();
  for (const field of fields) {
    const control = form.elements[field.id];
    if (control.disabled) continue;
    const raw = rawValue(control, field);
    if (raw !== "" && raw !== defaultValue(field)) params.set(field.id, raw);
  }
  if (form.elements.spendingPeriod.value === "monthly" && form.elements.monthlySpending.dataset.annualValue !== undefined) {
    params.set("monthlySpending", rawValue(form.elements.monthlySpending, fields.find((field) => field.id === "monthlySpending")));
    params.set("annualSpending", form.elements.monthlySpending.dataset.annualValue);
  }
  const query = params.toString();
  history.replaceState(
    null,
    "",
    `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`
  );
}
