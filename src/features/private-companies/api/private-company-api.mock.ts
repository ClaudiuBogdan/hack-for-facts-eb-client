import {
  privateCompanyProfileSchema,
  type PrivateCompanyProfile,
  type PrivateCompanyPublicMoney,
} from '@/schemas/private-company'
import { getMockPrivateCompanyProfile } from '../mocks/fixtures'

export async function fetchPrivateCompanyProfileMock(
  cui: string,
): Promise<PrivateCompanyProfile | null> {
  await new Promise((resolve) => setTimeout(resolve, 120))
  const profile = getMockPrivateCompanyProfile(cui)
  if (profile === null) {
    return null
  }
  return privateCompanyProfileSchema.parse(profile)
}

/** The fixture's public money, as its profile carries it. */
export async function fetchCompanyPublicMoneyMock(cui: string): Promise<PrivateCompanyPublicMoney | null> {
  const profile = await fetchPrivateCompanyProfileMock(cui)
  return profile?.publicMoney ?? null
}
