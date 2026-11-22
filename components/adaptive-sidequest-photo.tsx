
"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  ImageIcon,
} from "lucide-react";

type AdaptiveSidequestPhotoProps = {
  src: string | null;
  title: string;
  place: string | null;
  credit: string | null;
  license: string | null;
  licenseUrl: string | null;
  sourceUrl: string | null;
};

const MAX_PHOTO_WIDTH = 440;
const MAX_PHOTO_HEIGHT = 340;

export default function AdaptiveSidequestPhoto({
  src,
  title,
  place,
  credit,
  license,
  licenseUrl,
  sourceUrl,
}: AdaptiveSidequestPhotoProps) {
  const [imageSize, setImageSize] = useState<{
    src: string;
    width: number;
  } | null>(null);

  const [failedSrc, setFailedSrc] = useState<
    string | null
  >(null);

  const imageAvailable =
    Boolean(src) && failedSrc !== src;

  const cardWidth =
    imageSize?.src === src
      ? imageSize.width
      : 340;

  function handleImageLoad(
    event: React.SyntheticEvent<HTMLImageElement>
  ) {
    if (!src) return;

    const image = event.currentTarget;

    const naturalWidth = image.naturalWidth;
    const naturalHeight = image.naturalHeight;

    if (naturalWidth <= 0 || naturalHeight <= 0) {
      return;
    }

    // Scale the image proportionally to fit both limits.
    // Portrait images get narrower cards.
    // Landscape images get wider cards.
    const scale = Math.min(
      1,
      MAX_PHOTO_WIDTH / naturalWidth,
      MAX_PHOTO_HEIGHT / naturalHeight
    );

    setImageSize({
      src,
      width: Math.round(naturalWidth * scale),
    });
  }

  return (
    <figure
      className="max-w-full shrink-0 self-start overflow-hidden rounded-xl border border-[#E6D9C9] bg-[#FAF5EB]"
      style={{
        width: imageAvailable
          ? cardWidth
          : 300,
      }}
    >
      <div className="border-b border-[#EAE0D3] px-4 py-3">
        <h3 className="text-[12px] font-semibold text-[#352D28]">
          Photo
        </h3>
      </div>

      {imageAvailable && src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={
            place
              ? `Photograph of ${place}`
              : `Photo for ${title}`
          }
          onLoad={handleImageLoad}
          onError={() => setFailedSrc(src)}
          className="block h-auto w-full"
        />
      ) : (
        <div className="flex h-[200px] flex-col items-center justify-center gap-2 bg-[#EFE2D1] text-[#AA795F]">
          <ImageIcon size={27} strokeWidth={1.5} />

          <span className="text-[11px]">
            No saved photograph
          </span>
        </div>
      )}

      {(credit || license || sourceUrl) &&
        imageAvailable && (
          <figcaption className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-t border-[#EAE0D3] px-3 py-2.5 text-[10px] leading-4 text-[#8C7E72]">
            {credit && <span>Photo: {credit}</span>}

            {license && (
              <>
                <span>·</span>

                {licenseUrl ? (
                  <a
                    href={licenseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-[#9B6853]"
                  >
                    {license}
                  </a>
                ) : (
                  <span>{license}</span>
                )}
              </>
            )}

            {sourceUrl && (
              <>
                <span>·</span>

                <a
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 underline hover:text-[#9B6853]"
                >
                  Source
                  <ArrowUpRight size={11} />
                </a>
              </>
            )}
          </figcaption>
        )}
    </figure>
  );
}
