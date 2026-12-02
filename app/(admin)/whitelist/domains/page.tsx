import { WhitelistPage } from "../whitelist-page";

export default async function DomainsPage({ searchParams }: PageProps<"/whitelist/domains">) {
  return <WhitelistPage kind="domains" query={await searchParams} />;
}
