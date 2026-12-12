import { fields, groups } from "./fields.js";

const SUFFIX = { percent: "%", age: "years" };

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
      type: "number",
      inputmode: field.kind === "age" ? "numeric" : "decimal",
      step: field.kind === "age" ? "1" : "any",
      min: field.min,
      max: field.max,
      value: initial,
      required: !field.optional,
      "aria-describedby": describedBy,
    });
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
      const valid = field.kind === "select" ? raw in field.options : raw !== null && raw !== "" && Number.isFinite(Number(raw));
      return [field.id, valid ? raw : String(field.default)];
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
        el("details", { class: "group", "data-group": group.id }, el("summary", {}, group.title), body)
      );
    } else {
      form.append(
        el("fieldset", { class: "group", "data-group": group.id }, el("legend", {}, group.title), body)
      );
    }
  }
}

// Returns { values, errors } where errors maps field id to a message.
export function readForm(form) {
  const values = {};
  const errors = {};
  for (const field of fields) {
    const control = form.elements[field.id];
    const raw = control.value.trim();
    if (field.kind === "select") {
      values[field.id] = raw;
      continue;
    }
    if (control.validity.badInput) {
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
    const raw = form.elements[field.id].value.trim();
    if (raw !== "" && raw !== String(field.default)) params.set(field.id, raw);
  }
  const query = params.toString();
  history.replaceState(
    null,
    "",
    `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`
  );
}
