import { LionBetHero } from '@/features/storefront/sportsbook/screens/LionBetHero'
import { SportsbookHome } from '@/features/storefront/sportsbook/screens/SportsbookHome'
import { StorefrontLayout } from '@/features/storefront/customer/components/StorefrontLayout'
import { loadBoardCatalog } from '@/features/storefront/lib/data/catalog-route'
import { storefrontTitle } from '@/features/storefront/lib/data/brand'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  return { title: await storefrontTitle('Sports') }
}

export default async function Home() {
  return <StorefrontLayout><LionBetHero /><SportsbookHome initialCatalog={await loadBoardCatalog()} /></StorefrontLayout>
}
