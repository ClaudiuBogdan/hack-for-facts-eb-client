import assert from "node:assert/strict";
import { test } from "node:test";

import { apiDownFault, askAgainIfLate, headOf, oneReadFault, readFault } from "./lib/record-heads.mjs";

const WHOLE = { status: 200, title: "Cluj-Napoca — Achiziții publice", canonical: "/procurement/institutions/4305857", robots: "index,follow" };
const GENERIC = { status: 503, title: "Transparenta.eu", canonical: undefined, robots: undefined };

test("reads the title, the robots line and the canonical without its origin", () => {
  assert.deepEqual(
    headOf('<head><title data-x="1">A</title><meta name="robots" content="noindex"/><link rel="canonical" href="http://127.0.0.1:41/x?y=1"/></head><title>B</title>'),
    { title: "A", canonical: "/x?y=1", robots: "noindex" },
  );
});

test("a record that is not read with the API answering is a fault: nothing was checked", () => {
  assert.equal(readFault("/x", WHOLE), null);
  assert.match(readFault("/x", { ...WHOLE, status: 404 }), /HTTP 404/u);
  assert.match(readFault("/x", undefined), /HTTP none/u);
});

test("a page that was late is asked again, by itself; one that stays late is a fault", async () => {
  const asking = (...answers) => {
    let asked = 0;
    const ask = async () => answers[Math.min(asked++, answers.length - 1)];
    return { ask, asked: () => asked };
  };
  const recovers = asking(GENERIC, WHOLE);
  assert.equal(await askAgainIfLate(GENERIC, recovers.ask, { waitMs: 1 }), WHOLE);
  assert.equal(recovers.asked(), 2);
  const stays = asking(GENERIC);
  assert.match(readFault("/x", await askAgainIfLate(GENERIC, stays.ask, { waitMs: 1 })), /HTTP 503/u);
  assert.equal(stays.asked(), 3);
  // Only lateness passes: nothing else is asked twice.
  for (const status of [200, 404, 500]) {
    const other = asking(WHOLE);
    assert.equal((await askAgainIfLate({ ...WHOLE, status }, other.ask, { waitMs: 1 })).status, status);
    assert.equal(other.asked(), 0);
  }
});

test("with the API down a page is an error, or says what it says when the API answers", () => {
  assert.equal(apiDownFault("/x", GENERIC, WHOLE), null);
  assert.equal(apiDownFault("/x", WHOLE, WHOLE), null);
  assert.match(apiDownFault("/x", { ...WHOLE, title: "Instituție CUI 4305857" }, WHOLE), /CUI 4305857/u);
  // A 404 takes the page out of the index: a failed read never says that a record does not exist.
  assert.match(apiDownFault("/x", { ...GENERIC, status: 404 }, WHOLE), /"status":404/u);
  assert.equal(apiDownFault("/x", { ...GENERIC, status: 404 }, { ...GENERIC, status: 404 }), null);
});

test("one failed read takes a page down only where the read is listed", () => {
  assert.equal(oneReadFault("/alegeri/loc/54975", "ElectionsPlaceIdentity", GENERIC, WHOLE), null);
  assert.match(oneReadFault("/procurement/institutions/4305857", "ProcurementBuyerFrameworks", GENERIC, WHOLE), /503 because ProcurementBuyerFrameworks/u);
  assert.match(oneReadFault("/alegeri/loc/54975", "ElectionsPlaceIdentity", { ...GENERIC, status: 404 }, WHOLE), /HTTP 404/u);
  // Listed for one page alone.
  assert.equal(oneReadFault("/companies/1590082", "CompanyProfile", GENERIC, WHOLE), null);
  assert.notEqual(oneReadFault("/procurement/suppliers/1590082", "CompanyProfile", GENERIC, WHOLE), null);
  // A code the site's own list holds needs no API; one that only the API holds does.
  assert.equal(oneReadFault("/classifications/functional/65.06.01", "AllFunctionalClassifications", GENERIC, WHOLE), null);
  assert.match(oneReadFault("/classifications/functional/65", "AllFunctionalClassifications", GENERIC, WHOLE), /503 because AllFunctionalClassifications/u);
});

test("one failed read that leaves the page up changes neither its title, nor its robots line, nor its address", () => {
  const path = "/procurement/institutions/4305857";
  assert.equal(oneReadFault(path, "ProcurementBuyerExtras", WHOLE, WHOLE), null);
  for (const change of [{ title: "Instituție CUI 4305857" }, { robots: "noindex" }, { canonical: undefined }]) {
    assert.notEqual(oneReadFault(path, "ProcurementBuyerExtras", { ...WHOLE, ...change }, WHOLE), null);
  }
  assert.equal(oneReadFault("/legislation/acts/72159", "LegalActAccess", { ...WHOLE, title: "Act normativ", robots: "noindex", canonical: undefined }, WHOLE), null);
});
