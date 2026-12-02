import { DictionaryPage } from "../dictionary-page";

export default async function TermTypesPage({ searchParams }: PageProps<"/term-types">) {
  return <DictionaryPage kind="term_types" query={await searchParams} />;
}
