import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import { getListing } from '../api/catalogManagement';
import { useProductDraft } from '../store/productDraft';

/**
 * Load a saved product into the wizard and open its first step. Guests have no product detail
 * screen, so this is how they get back into a draft (from the guest home or the chat).
 */
export async function openDraftInWizard(
  navigation: Pick<NativeStackNavigationProp<RootStackParamList>, 'navigate'>,
  listingId: string,
): Promise<void> {
  const listing = await getListing(listingId);
  useProductDraft.getState().startEdit(listing);
  navigation.navigate('ProductWizardBasics');
}
