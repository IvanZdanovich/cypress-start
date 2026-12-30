import { PRODUCT_COUNT } from '../../constants/ui/inventory-page.ui.constraints';

const _addedProducts = utils.generateArrayOfRandomIndices(utils.getRandomNumber(1, PRODUCT_COUNT), PRODUCT_COUNT - 1);

export const cartPage__examples = {
  productIndices: {
    added: _addedProducts,
  },
  cartRowIndices: {
    removed: utils.getRandomNumber(0, _addedProducts.length),
  },
};
