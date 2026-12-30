/**
 * @module Price — UI Constraints
 * @description How SauceDemo displays prices, on every page that shows one.
 *
 * Import in specs, examples, and commands:
 *   import { PRICE_DECIMAL_PLACES, PRICE_FORMAT } from '../../constants/ui/price.ui.constraints';
 */

/** Number of decimal places in every displayed price, including the item total, tax, and total. */
export const PRICE_DECIMAL_PLACES = 2;

/** A displayed price: a dollar sign, one or more digits, a dot, and the decimal places. Matches "$9.99" and "$100.50". */
export const PRICE_FORMAT = new RegExp(`^\\$\\d+\\.\\d{${PRICE_DECIMAL_PLACES}}$`);
