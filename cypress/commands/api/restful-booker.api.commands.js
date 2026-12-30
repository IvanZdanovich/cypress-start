import { HTTP_STATUS } from '../../constants/api/common.api.constraints';

// Helper function to map camelCase fields to API's lowercase format
const mapBookingFields = (body) => {
  const mapped = {};

  if (body.firstname !== undefined) mapped.firstname = body.firstname;
  if (body.lastname !== undefined) mapped.lastname = body.lastname;
  if (body.totalPrice !== undefined) mapped.totalprice = body.totalPrice;
  if (body.depositPaid !== undefined) mapped.depositpaid = body.depositPaid;
  if (body.additionalNeeds !== undefined) mapped.additionalneeds = body.additionalNeeds;

  if (body.bookingDates !== undefined) {
    mapped.bookingdates = {
      checkin: body.bookingDates.checkin,
      checkout: body.bookingDates.checkout,
    };
  }

  return mapped;
};

/**
 * Get authentication token for RestfulBooker API
 * @param {Object} request
 * @param {Object} request.body - User credentials
 * @param {string} request.body.username - Username
 * @param {string} request.body.password - Password
 * @param {Object} [request.restOptions] - Additional Cypress request options
 */
Cypress.Commands.add('restfulBooker__getAuthToken__POST', ({ body, restOptions = {} }) => {
  const { username, password } = body;

  return cy.request({
    method: 'POST',
    url: urls.api.auth,
    headers: {
      'Content-Type': 'application/json',
    },
    body: {
      username,
      password,
    },
    ...restOptions,
  });
});

/**
 * Create a new booking
 * @param {Object} request
 * @param {Object} request.body - Booking data
 * @param {Object} [request.restOptions] - Additional Cypress request options
 */
Cypress.Commands.add('restfulBooker__createBooking__POST', ({ body, restOptions = {} }) => {
  const mappedBody = mapBookingFields(body);

  return cy.request({
    method: 'POST',
    url: urls.api.booking,
    headers: {
      'Content-Type': 'application/json',
    },
    body: mappedBody,
    ...restOptions,
  });
});

/**
 * Get booking IDs with optional filters
 * @param {Object} [request]
 * @param {Object} [request.qs] - Query parameters for filtering
 * @param {string} [request.qs.firstname] - Filter by firstname
 * @param {string} [request.qs.lastname] - Filter by lastname
 * @param {string} [request.qs.checkin] - Filter by checkin date (YYYY-MM-DD)
 * @param {string} [request.qs.checkout] - Filter by checkout date (YYYY-MM-DD)
 */
Cypress.Commands.add('restfulBooker__getBookingIds__GET', ({ qs: params = {} } = {}) => {
  const filteredParams = {};

  if (params.firstname !== undefined) filteredParams.firstname = params.firstname;
  if (params.lastname !== undefined) filteredParams.lastname = params.lastname;
  if (params.checkin !== undefined) filteredParams.checkin = params.checkin;
  if (params.checkout !== undefined) filteredParams.checkout = params.checkout;

  return cy.request({
    method: 'GET',
    url: urls.api.booking,
    qs: filteredParams,
    headers: {
      'Content-Type': 'application/json',
    },
  });
});

/**
 * Get booking details by ID
 * @param {Object} request
 * @param {number|string} request.bookingId - Booking ID
 * @param {Object} [request.restOptions] - Additional Cypress request options
 */
Cypress.Commands.add('restfulBooker__getBookingById__GET', ({ bookingId, restOptions = {} }) => {
  return cy.request({
    method: 'GET',
    url: `${urls.api.booking}/${bookingId}`,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    ...restOptions,
  });
});

/**
 * Fully update an existing booking (PUT)
 * @param {Object} request
 * @param {string} request.token - Authentication token
 * @param {number|string} request.bookingId - Booking ID
 * @param {Object} request.body - Complete booking data
 * @param {Object} [request.restOptions] - Additional Cypress request options
 */
Cypress.Commands.add('restfulBooker__updateBooking__PUT', ({ token, bookingId, body, restOptions = {} }) => {
  const mappedBody = mapBookingFields(body);

  return cy.request({
    method: 'PUT',
    url: `${urls.api.booking}/${bookingId}`,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Cookie: `token=${token}`,
    },
    body: mappedBody,
    ...restOptions,
  });
});

/**
 * Partially update an existing booking (PATCH)
 * @param {Object} request
 * @param {string} request.token - Authentication token
 * @param {number|string} request.bookingId - Booking ID
 * @param {Object} request.body - Partial booking data to update
 * @param {Object} [request.restOptions] - Additional Cypress request options
 */
Cypress.Commands.add('restfulBooker__partialUpdateBooking__PATCH', ({ token, bookingId, body, restOptions = {} }) => {
  const mappedBody = mapBookingFields(body);

  return cy.request({
    method: 'PATCH',
    url: `${urls.api.booking}/${bookingId}`,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Cookie: `token=${token}`,
    },
    body: mappedBody,
    ...restOptions,
  });
});

/**
 * Delete a booking
 * @param {Object} request
 * @param {string} request.token - Authentication token
 * @param {number|string} request.bookingId - Booking ID
 * @param {Object} [request.restOptions] - Additional Cypress request options
 */
Cypress.Commands.add('restfulBooker__deleteBooking__DELETE', ({ token, bookingId, restOptions = {} }) => {
  return cy.request({
    method: 'DELETE',
    url: `${urls.api.booking}/${bookingId}`,
    headers: {
      'Content-Type': 'application/json',
      Cookie: `token=${token}`,
    },
    ...restOptions,
  });
});

/**
 * Delete every booking the examples describe: by ID once the spec has stored one, else by exact name, because the API
 * cannot search by name prefix. The ID also finds a booking whose name an update changed.
 * @param {Object} examples - The spec's examples object, whose `auth.token` authorizes the deletes
 */
Cypress.Commands.add('restfulBooker__bulkDelete__DELETE', ({ auth, ...instances }) => {
  const bookings = [];
  const collectBookings = (value) => {
    if (!value || typeof value !== 'object') return;
    if ('firstname' in value && 'lastname' in value) bookings.push(value);
    else Object.values(value).forEach(collectBookings);
  };
  collectBookings(instances);

  const nameOf = ({ firstname, lastname }) => JSON.stringify([firstname, lastname]);
  const withId = bookings.filter(({ bookingId }) => typeof bookingId === 'number');
  const bookingIds = new Set(withId.map(({ bookingId }) => bookingId));
  const namesWithId = new Set(withId.map(nameOf));
  const namesToFind = new Map(bookings.filter((booking) => booking.firstname && booking.lastname && !namesWithId.has(nameOf(booking))).map((booking) => [nameOf(booking), booking]));

  namesToFind.forEach(({ firstname, lastname }) => {
    cy.restfulBooker__getBookingIds__GET({ qs: { firstname, lastname } }).then(({ body }) => {
      body.forEach(({ bookingid }) => bookingIds.add(bookingid));
    });
  });
  cy.then(() => {
    bookingIds.forEach((bookingId) => {
      cy.restfulBooker__deleteBooking__DELETE({ token: auth.token, bookingId, restOptions: { failOnStatusCode: false } }).then(({ status }) => {
        if (status === HTTP_STATUS.CREATED) cy.log(`Deleted booking ID: ${bookingId}`);
      });
    });
  });
});
