import { PRODUCT_COUNT } from '../../constants/ui/inventory-page.ui.constraints';

// At least two products, so one is left for Checkout after the removal, and up to the whole catalogue.
const _addedProducts = utils.generateArrayOfRandomIndices(utils.getRandomNumber(2, PRODUCT_COUNT + 1), PRODUCT_COUNT - 1);

export const cartPage__examples = {
  productIndices: {
    added: _addedProducts,
  },
  cartRowIndices: {
    removed: utils.getRandomNumber(0, _addedProducts.length),
  },
  cartItemCounts: {
    afterAdding: _addedProducts.length,
    afterRemoving: _addedProducts.length - 1,
  },
};
