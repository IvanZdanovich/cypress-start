/** Asserts the title, description and price of every chosen product, on the Cart page and on the Checkout Overview page. */
Cypress.Commands.add('cartPage__validateProductDetails', (chosenProducts) => {
  chosenProducts.forEach((product) => {
    cy.get(cartPage.item.title)
      .contains(product.title)
      .parent()
      .parent()
      .parent()
      .within(() => {
        cy.get(cartPage.item.title).should('have.text', product.title).and('be.visible');
        cy.get(cartPage.item.description).should('have.text', product.description).and('be.visible');
        cy.get(cartPage.item.price).should('have.text', `$${product.price}`).and('be.visible');
      });
  });
});

/** Asserts that the cart lists exactly the chosen products, by title and in any order. */
Cypress.Commands.add('cartPage__validateChosenProductTitles', (chosenProducts) => {
  cy.get(cartPage.item.title).should(($titles) => {
    const titles = $titles.get().map((title) => title.innerText);
    expect(titles).to.have.members(chosenProducts.map((product) => product.title));
  });
});

/**
 * Asserts that a removed product is no longer present in the cart.
 * When remainingCount is 0, asserts the cart has no items.
 * Otherwise, asserts none of the remaining items has the removed product's title.
 */
Cypress.Commands.add('cartPage__verifyProductRemoved', (removedTitle, remainingCount) => {
  if (remainingCount === 0) {
    cy.get(cartPage.items).should('not.exist');
    return;
  }
  cy.get(cartPage.items).each(($item) => {
    cy.wrap($item).find(cartPage.item.title).should('not.have.text', removedTitle);
  });
});
