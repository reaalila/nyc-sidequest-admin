import { RegistryPage } from "../registry-page";

export default async function ProvidersPage({ searchParams }: PageProps<"/llm-providers">) {
  return <RegistryPage kind="providers" query={await searchParams} />;
}
