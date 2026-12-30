import { inventoryPageHeader__examples as examples } from '../../integration-examples/ui/inventory-page.header.ui.examples';
import { SIDEBAR_ANIMATION_THRESHOLD } from '../../constants/ui/header-comp.ui.constraints';

describe('InventoryPage: Given STANDARD user on Inventory page, Header component', { testIsolation: false }, () => {
  let standardUser;

  before(() => {
    cy.common__getUserDataByRole(userRoles.STANDARD).then((user) => {
      standardUser = user;
    });
    cy.then(() => {
      cy.visit('/');
      cy.loginPage__logIn(standardUser);
      cy.headerComp__resetAppState();
    });
  });

  context('InventoryPage.Header.STANDARD: When user reviews the Header', () => {
    it('InventoryPage.Header.STANDARD: Then Title is displayed', () => {
      cy.get(headerComp.title).should('have.text', l10n['header.title']).and('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Cart button is displayed', () => {
      cy.get(headerComp.openCart).should('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar button is displayed', () => {
      cy.get(headerComp.sidebar.open).should('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar is not displayed', () => {
      cy.get(headerComp.sidebar.container).should('not.be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Cart badge is not displayed', () => {
      cy.get(headerComp.cartBadge).should('not.exist');
    });
  });

  context('InventoryPage.Header.STANDARD: When user opens the Sidebar', () => {
    before(() => {
      cy.get(headerComp.sidebar.open).click();
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar is displayed', () => {
      cy.get(headerComp.sidebar.container).should('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Close button is displayed', () => {
      cy.get(headerComp.sidebar.close).should('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Inventory option is displayed', () => {
      cy.get(headerComp.sidebar.openInventory).should('have.text', l10n['header.sidebar.inventory']).and('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then About option is displayed with external link', () => {
      cy.get(headerComp.sidebar.openAbout).should('have.text', l10n['header.sidebar.about']).and('have.attr', 'href', urls.external.about).and('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Reset App State option is displayed', () => {
      cy.get(headerComp.sidebar.resetAppState).should('have.text', l10n['header.sidebar.resetAppState']).and('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Logout option is displayed', () => {
      cy.get(headerComp.sidebar.logout).should('have.text', l10n['header.sidebar.logout']).and('be.visible');
    });
  });

  context('InventoryPage.Header.STANDARD: When user closes the Sidebar', () => {
    before(() => {
      cy.get(headerComp.sidebar.close).click();
    });
    it('InventoryPage.Header.STANDARD: Then user remains on the same page', () => {
      cy.url().should('eq', urls.pages.inventory);
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar button is displayed', () => {
      cy.get(headerComp.sidebar.open).should('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar is not displayed', () => {
      cy.get(headerComp.sidebar.container).should('not.be.visible');
    });
  });

  context('InventoryPage.Header.STANDARD: When user adds a product to cart', () => {
    before(() => {
      cy.inventoryPage__addProductToCart(examples.productIndices.added);
    });
    it('InventoryPage.Header.STANDARD: Then Cart badge displays count of added products', () => {
      cy.headerComp__verifyCartBadge(examples.cartBadgeCounts.oneProduct);
    });
  });

  context('InventoryPage.Header.STANDARD: When user clicks Reset App State', () => {
    before(() => {
      cy.headerComp__openSidebar();
      cy.get(headerComp.sidebar.resetAppState).click({ animationDistanceThreshold: SIDEBAR_ANIMATION_THRESHOLD });
      cy.get(headerComp.sidebar.close).click();
    });
    it('InventoryPage.Header.STANDARD: Then Cart badge is not displayed', () => {
      cy.get(headerComp.cartBadge).should('not.exist');
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar is not displayed', () => {
      cy.get(headerComp.sidebar.container).should('not.be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Remove button of the added product is still displayed', { req: { bugs: ['BUG-HEADER-001'] } }, () => {
      cy.get(inventoryPage.cards).eq(examples.productIndices.added).find(inventoryPage.card.remove).should('be.visible');
    });
  });

  context('InventoryPage.Header.STANDARD: When user clicks on Cart button', () => {
    before(() => {
      cy.get(headerComp.openCart).click();
    });
    it('InventoryPage.Header.STANDARD: Then user is redirected to the Cart page URL', () => {
      cy.url().should('eq', urls.pages.cart);
    });
    it('InventoryPage.Header.STANDARD: Then Cart page title is displayed', () => {
      cy.get(cartPage.title).should('have.text', l10n['cartPage.title']).and('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Cart button is displayed', () => {
      cy.get(headerComp.openCart).should('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar button is displayed', () => {
      cy.get(headerComp.sidebar.open).should('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar is not displayed', () => {
      cy.get(headerComp.sidebar.container).should('not.be.visible');
    });
  });

  context('InventoryPage.Header.STANDARD: When user clicks on Inventory option', () => {
    before(() => {
      cy.headerComp__openSidebar();
      cy.get(headerComp.sidebar.openInventory).click();
    });
    it('InventoryPage.Header.STANDARD: Then user is redirected to the Inventory page URL', () => {
      cy.url().should('eq', urls.pages.inventory);
    });
    it('InventoryPage.Header.STANDARD: Then Inventory page title is displayed', () => {
      cy.get(inventoryPage.title).should('have.text', l10n['inventoryPage.title']).and('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Cart button is displayed', () => {
      cy.get(headerComp.openCart).should('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar button is displayed', () => {
      cy.get(headerComp.sidebar.open).should('be.visible');
    });
    it('InventoryPage.Header.STANDARD: Then Sidebar is not displayed', () => {
      cy.get(headerComp.sidebar.container).should('not.be.visible');
    });
  });

  context('InventoryPage.Header.STANDARD: When user logs out', () => {
    before(() => {
      cy.headerComp__logOut();
    });
    it('InventoryPage.Header.STANDARD: Then user is redirected to the Login page URL', () => {
      cy.url().should('eq', urls.pages.login);
    });
    it('InventoryPage.Header.STANDARD: Then Login page title is displayed', () => {
      cy.get(loginPage.title).should('have.text', l10n['loginPage.title']).and('be.visible');
    });
  });
});
