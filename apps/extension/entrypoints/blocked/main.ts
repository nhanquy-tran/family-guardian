import { describeBlock, describeBlockDetail, describeBlockFromStorage } from "../../lib/blocked";

const domain = new URLSearchParams(location.search).get("d") ?? "";
const target = document.getElementById("domain");
if (target !== null) target.textContent = domain;
const heading = document.getElementById("heading");
if (heading !== null) heading.textContent = describeBlock(location.search);
const detail = document.getElementById("detail");
if (detail !== null) detail.textContent = describeBlockDetail(location.search);
if (domain !== "") void browser.runtime.sendMessage({ type: "blocked", domain });
if (heading !== null) {
  void describeBlockFromStorage(location.search, (key) => browser.storage.local.get(key)).then((text) => {
    heading.textContent = text;
  });
}
