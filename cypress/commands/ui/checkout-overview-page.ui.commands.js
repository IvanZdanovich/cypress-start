/**
 * Asserts, to the cent, that the item total equals the sum of the chosen prices and that total = item total + tax.
 *
 * Amounts are compared in integer cents, never as strings, because the page can show a raw floating-point sum such as
 * "Item total: $59.980000000000004" (BUG-PURCHASE-001). The check runs for every product combination: the value must
 * be right even while its formatting is wrong, and the spec links the formatting bug through req.bugs.
 */
Cypress.Commands.add('checkoutOverviewPage__validatePriceSummary', (chosenProducts, decimalPlaces) => {
  const toCents = (amount) => Math.round(amount * 10 ** decimalPlaces);
  const centsIn = (text, label) => toCents(parseFloat(text.replace(`${label}: $`, '')));
  const itemTotalCents = chosenProducts.reduce((sum, product) => sum + toCents(product.price), 0);

  cy.get(checkoutOverviewPage.itemsTotal).invoke('text').as('itemsTotalText');
  cy.get(checkoutOverviewPage.tax).invoke('text').as('taxText');
  cy.get(checkoutOverviewPage.priceTotal).invoke('text').as('totalText');
  cy.then(function () {
    const taxCents = centsIn(this.taxText, l10n['checkoutOverviewPage.tax']);
    expect(centsIn(this.itemsTotalText, l10n['checkoutOverviewPage.itemTotal']), 'item total in cents').to.equal(itemTotalCents);
    expect(centsIn(this.totalText, l10n['checkoutOverviewPage.total']), 'total in cents').to.equal(itemTotalCents + taxCents);
  });
});
