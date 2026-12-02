import { WhitelistPage } from "../whitelist-page";

export default async function EmailAddressesPage({ searchParams }: PageProps<"/whitelist/email-addresses">) {
  return <WhitelistPage kind="addresses" query={await searchParams} />;
}
