import { DictionaryPage } from "../dictionary-page";

export default async function TermsPage({ searchParams }: PageProps<"/terms">) {
  return <DictionaryPage kind="terms" query={await searchParams} />;
}
