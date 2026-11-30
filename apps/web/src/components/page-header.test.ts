import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PageHeader } from "./page-header";
import { eyebrow, headline, pageLead } from "./ui";

describe("PageHeader", () => {
  it("renders the title alone", () => {
    const html = renderToStaticMarkup(createElement(PageHeader, { title: "Devices" }));
    expect(html).toContain(`<h1 class="${headline}">Devices</h1>`);
    expect(html).not.toContain(eyebrow);
    expect(html).not.toContain(pageLead);
    expect(html).not.toContain("<p");
  });

  it("renders eyebrow, lead and action", () => {
    const html = renderToStaticMarkup(
      createElement(PageHeader, { kicker: "Browsers", title: "Devices", lead: "Who is online", action: createElement("a", { href: "/x" }, "Go") }),
    );
    expect(html).toContain(`<span class="${eyebrow}">Browsers</span>`);
    expect(html).toContain(`<p class="${pageLead}">Who is online</p>`);
    expect(html).toContain('<a href="/x">Go</a>');
  });
});
