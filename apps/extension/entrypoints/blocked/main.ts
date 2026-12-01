import { describeBlock, describeBlockDetail } from "../../lib/blocked";

const domain = new URLSearchParams(location.search).get("d") ?? "";
const target = document.getElementById("domain");
if (target !== null) target.textContent = domain;
const heading = document.getElementById("heading");
if (heading !== null) heading.textContent = describeBlock(location.search);
const detail = document.getElementById("detail");
if (detail !== null) detail.textContent = describeBlockDetail(location.search);
if (domain !== "") void browser.runtime.sendMessage({ type: "blocked", domain });

// A custom category's name comes from the stored rules; the generic heading stays if it cannot be read.
void browser.storage.local
  .get("rulesCustomNames")
  .then((stored) => {
    const names = stored["rulesCustomNames"];
    if (heading !== null && typeof names === "object" && names !== null) {
      heading.textContent = describeBlock(location.search, names as Record<string, unknown>);
    }
  })
  .catch(() => undefined);
