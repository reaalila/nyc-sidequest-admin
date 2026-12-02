import { RegistryPage } from "../registry-page";

export default async function ModelsPage({ searchParams }: PageProps<"/llm-models">) {
  return <RegistryPage kind="models" query={await searchParams} />;
}
