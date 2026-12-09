import { TIMEOUTS } from '../../constants/timeouts';

/** How long one click on the menu button gets to open the sidebar before the button is clicked again. */
const SIDEBAR_CLICK_WINDOW = TIMEOUTS.uiAssertion / 3;
/** How long the sidebar gets to open across all clicks. */
const SIDEBAR_OPEN_TIMEOUT = TIMEOUTS.uiCommand * 2;

/**
 * Opens the sidebar and waits until it reports itself open (`aria-hidden="false"`).
 * An early click on the menu button can leave the menu closed, and a link inside a closed menu is never visible,
 * so the button is clicked again each time SIDEBAR_CLICK_WINDOW passes with the menu still closed.
 * The click is a native DOM click because `.should()` retries its callback but cannot queue `cy.click()`.
 */
function openSidebar() {
  let clicks = 0;
  let lastClickAt = 0;
  cy.get(headerComp.sidebar.container, { timeout: SIDEBAR_OPEN_TIMEOUT }).should(($sidebar) => {
    const isOpen = $sidebar.attr('aria-hidden') === 'false';
    if (!isOpen && Date.now() - lastClickAt >= SIDEBAR_CLICK_WINDOW) {
      const menuButton = Cypress.$(headerComp.sidebar.open).get(0);
      if (menuButton) {
        menuButton.click();
        clicks += 1;
        lastClickAt = Date.now();
        Cypress.log({ name: 'openSidebar', message: `menu button click ${clicks}` });
      }
    }
    expect($sidebar, `sidebar after ${clicks} menu button click(s)`).to.have.attr('aria-hidden', 'false');
  });
}

Cypress.Commands.add('headerComp__openSidebar', () => {
  openSidebar();
});

Cypress.Commands.add('headerComp__resetAppState', () => {
  cy.then(() => {
    openSidebar();
  });
  cy.then(() => {
    cy.get(headerComp.sidebar.resetAppState).click({ animationDistanceThreshold: 1 });
    cy.get(headerComp.sidebar.close).click();
    cy.get(headerComp.sidebar.container).should('have.attr', 'aria-hidden', 'true');
    cy.reload();
  });
});

Cypress.Commands.add('headerComp__logOut', () => {
  cy.then(() => {
    openSidebar();
  });
  cy.then(() => {
    cy.get(headerComp.sidebar.logout).click();
  });
});

Cypress.Commands.add('headerComp__verifyCartBadge', (expectedCount) => {
  if (expectedCount === 0) {
    cy.get(headerComp.cartBadge).should('not.exist');
  } else {
    cy.get(headerComp.cartBadge).should('have.text', String(expectedCount)).and('be.visible');
  }
});
