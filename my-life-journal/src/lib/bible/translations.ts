export type Provider = "bundled" | "api_bible" | "esv" | "nlt";
export type LicenceStatus = "public_domain" | "licence_required" | "licensed";

export interface Translation {
  id: string;
  abbreviation: string;
  name: string;
  provider: Provider;
  provider_ref: string;
  licence_status: LicenceStatus;
  enabled: boolean;
  copyright_notice: string;
  attribution_url: string;
  territory_note: string;
  allow_compare: boolean;
  allow_offline: boolean;
  /** Most verses a person may copy at once; 0 means copying is off. */
  max_copy_verses: number;
  sort_order: number;
}

/** What the browser receives: the record plus whether it can actually be read now. */
export interface TranslationView extends Translation {
  available: boolean;
  unavailable_reason: "" | "licence" | "disabled" | "key" | "offline";
}

export const DEFAULT_TRANSLATION = "bsb";

const bundled = (t: Pick<Translation, "id" | "abbreviation" | "name" | "copyright_notice" | "attribution_url" | "sort_order"> & Partial<Translation>): Translation => ({
  provider: "bundled", provider_ref: t.id, licence_status: "public_domain", enabled: true,
  territory_note: "", allow_compare: true, allow_offline: true, max_copy_verses: 200, ...t,
});
const licensed = (t: Pick<Translation, "id" | "abbreviation" | "name" | "provider" | "copyright_notice" | "attribution_url" | "sort_order">): Translation => ({
  provider_ref: "", licence_status: "licence_required", enabled: false, territory_note: "",
  allow_compare: false, allow_offline: false, max_copy_verses: 0, ...t,
});

/**
 * Shipped catalog. Used as is when Supabase is not connected; otherwise the
 * bible_translations table (seeded from this list) is the source of truth.
 */
export const CATALOG: Translation[] = [
  bundled({ id: "bsb", abbreviation: "BSB", name: "Berean Standard Bible", sort_order: 10, attribution_url: "https://berean.bible",
    copyright_notice: "Berean Standard Bible. Dedicated to the public domain on April 30, 2023." }),
  bundled({ id: "kjv", abbreviation: "KJV", name: "King James Version", sort_order: 20, attribution_url: "",
    copyright_notice: "King James Version. Public domain outside the United Kingdom.",
    territory_note: "In the United Kingdom the KJV is under Crown rights administered by Cambridge University Press. Turn it off, or obtain permission, before offering the app there." }),
  bundled({ id: "web", abbreviation: "WEB", name: "World English Bible", sort_order: 30, attribution_url: "https://worldenglish.bible",
    copyright_notice: "World English Bible. Public domain." }),
  bundled({ id: "asv", abbreviation: "ASV", name: "American Standard Version", sort_order: 40, attribution_url: "",
    copyright_notice: "American Standard Version (1901). Public domain." }),
  licensed({ id: "niv", abbreviation: "NIV", name: "New International Version", provider: "api_bible", sort_order: 50, attribution_url: "https://www.biblica.com",
    copyright_notice: "Holy Bible, New International Version®, NIV® Copyright ©1973, 1978, 1984, 2011 by Biblica, Inc.® Used by permission. All rights reserved worldwide." }),
  licensed({ id: "esv", abbreviation: "ESV", name: "English Standard Version", provider: "esv", sort_order: 60, attribution_url: "https://www.esv.org",
    copyright_notice: "Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved." }),
  licensed({ id: "nlt", abbreviation: "NLT", name: "New Living Translation", provider: "nlt", sort_order: 70, attribution_url: "https://www.tyndale.com",
    copyright_notice: "Scripture quotations are taken from the Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. Used by permission of Tyndale House Publishers. All rights reserved." }),
  licensed({ id: "nkjv", abbreviation: "NKJV", name: "New King James Version", provider: "api_bible", sort_order: 80, attribution_url: "https://www.thomasnelson.com",
    copyright_notice: "Scripture taken from the New King James Version®. Copyright © 1982 by Thomas Nelson. Used by permission. All rights reserved." }),
];
