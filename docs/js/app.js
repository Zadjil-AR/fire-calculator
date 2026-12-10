import { fireNumber } from "./calculator.js";

const form = document.getElementById("calculator-form");
const result = document.getElementById("result");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const value = fireNumber(
      parseFloat(document.getElementById("expenses").value),
      parseFloat(document.getElementById("rate").value)
    );
    result.textContent = `FIRE number: ${value.toLocaleString(undefined, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
    })}`;
  } catch (err) {
    result.textContent = err.message;
  }
});
