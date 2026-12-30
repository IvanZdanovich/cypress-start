import { PRODUCT_COUNT } from '../../constants/ui/inventory-page.ui.constraints';

// From two products up to the whole catalogue.
const _addedProducts = utils.generateArrayOfRandomIndices(utils.getRandomNumber(2, PRODUCT_COUNT + 1), PRODUCT_COUNT - 1);

export const completePurchase__examples = {
  productIndices: {
    added: _addedProducts,
  },
  cartBadgeCounts: {
    allAdded: _addedProducts.length,
  },
  deliveryInfo: {
    firstName: utils.generateRandomString(utils.getRandomNumber(5, 15)),
    lastName: utils.generateRandomString(utils.getRandomNumber(5, 15)),
    zip: utils.generateRandomString(5, '0123456789'),
  },
};
