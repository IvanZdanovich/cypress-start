import { PRODUCT_COUNT } from '../../constants/ui/inventory-page.ui.constraints';

const _added = utils.getRandomNumber(0, PRODUCT_COUNT);

export const inventoryPageHeader__examples = {
  productIndices: {
    added: _added,
  },
  cartBadgeCounts: {
    oneProduct: [_added].length,
  },
};
