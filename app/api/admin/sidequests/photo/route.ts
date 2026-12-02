
import { NextResponse } from "next/server";
import { validatePhoto } from "@/lib/admin-wikimedia-photo";
import { getSuperAdminApiAccess } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

type CommonsMetaValue = { value?: string };

type CommonsImageInfo = {
  url?: string;
  thumburl?: string;
  descriptionurl?: string;
  mime?: string;
  extmetadata?: Record<string, CommonsMetaValue>;
};

type CommonsPage = {
  title?: string;
  imageinfo?: CommonsImageInfo[];
};

type CommonsResponse = {
  query?: { pages?: Record<string, CommonsPage> };
};

function cleanMetadata(value?: string) {
  return (value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function validHttpsUrl(value: string | undefined) {
  if (!value) return null;

  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

async function searchCommons(place: string) {
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    generator: "search",
    gsrsearch: `"${place.replace(/"/g, "")}"`,
    gsrnamespace: "6",
    gsrlimit: "12",
    prop: "imageinfo",
    iiprop: "url|extmetadata|mime",
    iiurlwidth: "1400",
  });

  const response = await fetch(
    `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
    {
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    }
  );

  if (!response.ok) {
    throw new Error("Wikimedia image lookup failed.");
  }

  const data = (await response.json()) as CommonsResponse;
  const pages = Object.values(data.query?.pages ?? {});

  for (const page of pages) {
    const info = page.imageinfo?.[0];
    if (!info) continue;

    if (!/^image\/(jpeg|png|webp)$/i.test(info.mime ?? "")) {
      continue;
    }

    const sourceUrl = validHttpsUrl(info.descriptionurl);

    if (!sourceUrl) continue;

    // Only reuse media that clearly declares a compatible free license.
    const meta = info.extmetadata ?? {};

    const license = cleanMetadata(
      meta.LicenseShortName?.value ?? meta.UsageTerms?.value
    );

    const attribution = {
      place,
      credit: cleanMetadata(meta.Artist?.value),
      license,
      sourceUrl,
      licenseUrl: meta.LicenseUrl?.value?.trim() || null,
    };
    for (const rawUrl of new Set([info.thumburl, info.url])) {
      const photo = validatePhoto({ ...attribution, url: validHttpsUrl(rawUrl) });
      if (!photo) continue;
      const requiredCredit = cleanMetadata(meta.Attribution?.value);
      if (!requiredCredit || requiredCredit === photo.credit) return photo;
      const credited = validatePhoto({ ...photo,
        credit: requiredCredit.includes(photo.credit) ? requiredCredit : `${photo.credit} · ${requiredCredit}`,
      });
      if (credited) return credited;
    }
  }

  return null;
}

export async function GET(request: Request) {
  try {
    const access = await getSuperAdminApiAccess();

    if (!access.authorized) {
      return access.response;
    }

    const url = new URL(request.url);
    const place = url.searchParams.get("place")?.trim() ?? "";

    if (place.length < 3 || place.length > 120) {
      return NextResponse.json(
        { error: "Please provide a valid NYC location." },
        { status: 400 }
      );
    }

    // First try the exact place, then search the place with NYC context.
    const photo =
      (await searchCommons(place)) ||
      (await searchCommons(`${place} New York`));

    return NextResponse.json({ photo });
  } catch (error) {
    console.error("Admin photo lookup error:", error);

    return NextResponse.json(
      { error: "Unable to look up a photo right now." },
      { status: 502 }
    );
  }
}
