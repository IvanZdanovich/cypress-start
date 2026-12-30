import { PRODUCT_COUNT } from '../../constants/ui/inventory-page.ui.constraints';

export const completePurchase__examples = {
  productIndices: {
    added: utils.generateArrayOfRandomIndices(utils.getRandomNumber(2, PRODUCT_COUNT), PRODUCT_COUNT - 1),
  },
  deliveryInfo: {
    firstName: utils.generateRandomString(utils.getRandomNumber(5, 15)),
    lastName: utils.generateRandomString(utils.getRandomNumber(5, 15)),
    zip: utils.generateRandomString(5, '0123456789'),
  },
};
