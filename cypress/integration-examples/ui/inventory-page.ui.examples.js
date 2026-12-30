import { PRODUCT_COUNT } from '../../constants/ui/inventory-page.ui.constraints';

const [_firstAdded, _secondAdded, _notAdded] = utils.generateArrayOfRandomIndices(3, PRODUCT_COUNT - 1);

export const inventoryPage__examples = {
  productIndices: {
    firstAdded: _firstAdded,
    secondAdded: _secondAdded,
    notAdded: _notAdded,
  },
  cartBadgeCounts: {
    empty: 0,
    oneProduct: [_firstAdded].length,
    twoProducts: [_firstAdded, _secondAdded].length,
  },
};
