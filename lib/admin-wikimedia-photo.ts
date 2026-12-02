function usableCredit(credit: string) {
  return Boolean(credit) &&
    !/no machine[- ]readable author|\bauthor (?:unknown|unavailable|not provided)\b/i.test(credit) &&
    !/^(?:unknown(?: author)?|not provided|n\/?a|wikimedia commons contributor)$/i.test(credit);
}

function canonicalLicenseUrl(license: string, value: unknown): string | null | undefined {
  const cc = license.match(/^CC (BY(?:-SA)?) (\d+\.\d+)(?: ([A-Z]{2}))?$/i);
  const cc0 = /^CC\s*0(?: 1\.0)?$/i.test(license);
  const publicDomain = /^(?:public domain(?: mark)?|PD(?:-[a-z0-9-]+)?)$/i.test(license);
  if (!cc && !cc0 && !publicDomain) return undefined;
  if (value == null || value === "") return publicDomain ? null : undefined;
  if (typeof value !== "string" || value.length > 600) return undefined;

  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.hostname !== "creativecommons.org" ||
      url.username || url.password || url.port) return undefined;
  const path = url.pathname.toLowerCase().replace(/\/$/, "");
  const expected = cc
    ? `/licenses/${cc[1].toLowerCase()}/${cc[2]}${cc[3] ? "/" + cc[3].toLowerCase() : ""}`
    : cc0 ? "/publicdomain/zero/1.0" : "/publicdomain/mark/1.0";
  if (path !== expected) return undefined;
  url.protocol = "https:";
  return url.href;
}

type SavedPhoto = {
  place: string;
  url: string;
  credit: string;
  license: string;
  sourceUrl: string;
  licenseUrl: string | null;
};

export function validatePhoto(value: unknown): SavedPhoto | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const photo = value as Record<string, unknown>;
  const fields = ["place", "url", "credit", "license", "sourceUrl"] as const;

  if (
    fields.some(
      (field) =>
        typeof photo[field] !== "string" ||
        (photo[field] as string).trim().length === 0 ||
        (photo[field] as string).length > 600
    )
  ) {
    return null;
  }

  try {
    const imageUrl = new URL(photo.url as string);
    const sourceUrl = new URL(photo.sourceUrl as string);

    if (
      imageUrl.protocol !== "https:" ||
      imageUrl.hostname !== "upload.wikimedia.org" ||
      sourceUrl.protocol !== "https:" ||
      sourceUrl.hostname !== "commons.wikimedia.org"
    ) {
      return null;
    }

    const credit = (photo.credit as string).trim();
    const license = (photo.license as string).trim();
    if (!usableCredit(credit)) return null;
    const licenseUrl = canonicalLicenseUrl(license, photo.licenseUrl);
    if (licenseUrl === undefined) return null;

    return {
      place: (photo.place as string).trim(),
      url: imageUrl.href,
      credit,
      license,
      sourceUrl: sourceUrl.href,
      licenseUrl,
    };
  } catch {
    return null;
  }
}
