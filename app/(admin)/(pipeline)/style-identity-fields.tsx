"use client";

import { useState } from "react";
import { suggestStyleSlug } from "@/lib/style-slug";
import { field, TextField } from "./pipeline-ui";

export function StyleIdentityFields({ initialName, reservedSlugs }: {
  initialName: string;
  reservedSlugs: string[];
}) {
  const [slug, setSlug] = useState(() => suggestStyleSlug(initialName, reservedSlugs));
  const [customized, setCustomized] = useState(false);

  return <div className="grid gap-3 sm:grid-cols-2">
    <TextField label="Style Name">
      <input name="name" className={field} defaultValue={initialName} maxLength={120} required
        onChange={(event) => {
          if (!customized) setSlug(suggestStyleSlug(event.target.value, reservedSlugs));
        }} />
    </TextField>
    <TextField label="Slug">
      <input name="slug" className={field} value={slug} maxLength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" required
        title="Use lowercase letters and numbers, separated by single hyphens."
        onChange={(event) => { setCustomized(true); setSlug(event.target.value); }} />
    </TextField>
  </div>;
}
