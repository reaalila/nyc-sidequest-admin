"use client";

import Link from "next/link";
import { traceLink } from "./llm-ui";

export function RegistryNameLink({ id, href, children }: { id: string; href: string; children: string }) {
  return <Link id={id} href={href} scroll={false} className={`${traceLink} cursor-pointer hover:underline`}
    onKeyDown={(event) => {
      if (event.key === " ") {
        event.preventDefault();
        event.currentTarget.click();
      }
    }}>{children}</Link>;
}
