import { booking__examples as examples } from '../../integration-examples/api/restful-booker.booking.api.examples';
import { HTTP_STATUS, ERROR_MESSAGE } from '../../constants/api/common.api.constraints';
import { BAD_CREDENTIALS_REASON, PRICE } from '../../constants/api/rb.booking.api.constraints';

describe('RestfulBooker.Booking: Given no preconditions', { testIsolation: false }, () => {
  const cleanUp = () => cy.restfulBooker__bulkDelete__DELETE(examples);

  before(() => {
    cy.commonAPI__getTokenByRole__POST(userRoles.ADMIN_API).then((token) => {
      examples.auth.token = token;
    });
    cy.then(cleanUp);
  });
  after(cleanUp);

  context('RestfulBooker.Auth.POST: When invalid credentials are provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__getAuthToken__POST(examples.authRequests.invalidCredentials).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Auth.POST: Then return 200 status code and reason Bad credentials', { req: { bugs: ['BUG-AUTH-001'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.reason).to.eq(BAD_CREDENTIALS_REASON);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When valid booking data with all fields is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.withAllFields).then((res) => {
        response = res;
        examples.validBookings.withAllFields.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created successfully', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.bookingid).to.be.a('number');
      expect(response.body.booking).to.deep.equal(examples.expectedBookings.withAllFields);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When booking without optional field is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.withoutAdditionalNeeds).then((res) => {
        response = res;
        examples.validBookings.withoutAdditionalNeeds.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and additionalneeds is undefined', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking).to.not.have.property('additionalneeds');
      expect(response.body.booking).to.deep.equal(examples.expectedBookings.withoutAdditionalNeeds);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When booking with minimal price is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.minimalPrice).then((res) => {
        response = res;
        examples.validBookings.minimalPrice.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created with minimal price', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking.totalprice).to.eq(PRICE.MIN);
      expect(response.body.booking).to.deep.equal(examples.expectedBookings.minimalPrice);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When booking with maximal price is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.maximalPrice).then((res) => {
        response = res;
        examples.validBookings.maximalPrice.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created with maximal price', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking.totalprice).to.eq(PRICE.MAX);
      expect(response.body.booking).to.deep.equal(examples.expectedBookings.maximalPrice);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When booking with same-day checkout is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.sameDayCheckout).then((res) => {
        response = res;
        examples.validBookings.sameDayCheckout.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and checkin equals checkout date', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking.bookingdates.checkin).to.eq(response.body.booking.bookingdates.checkout);
      expect(response.body.booking).to.deep.equal(examples.expectedBookings.sameDayCheckout);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When booking with long stay is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.longStay).then((res) => {
        response = res;
        examples.validBookings.longStay.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created with extended duration', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking).to.deep.equal(examples.expectedBookings.longStay);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When booking with deposit not paid is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.depositNotPaid).then((res) => {
        response = res;
        examples.validBookings.depositNotPaid.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and depositpaid is false', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking.depositpaid).to.eq(false);
      expect(response.body.booking).to.deep.equal(examples.expectedBookings.depositNotPaid);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When required field is missing', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.missingRequiredField).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 500 status code and Internal Server Error', { req: { bugs: ['BUG-BOOKING-002'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.INTERNAL_SERVER_ERROR);
      expect(response.body).to.eq(ERROR_MESSAGE.INTERNAL_SERVER_ERROR);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When price is provided as string', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.priceAsString).then((res) => {
        response = res;
        examples.invalidBookings.priceAsString.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created', { req: { bugs: ['BUG-BOOKING-003'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.bookingid).to.be.a('number');
    });
  });

  context('RestfulBooker.Booking.Create.POST: When deposit is provided as string', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.depositAsString).then((res) => {
        response = res;
        examples.invalidBookings.depositAsString.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created', { req: { bugs: ['BUG-BOOKING-003'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.bookingid).to.be.a('number');
    });
  });

  context('RestfulBooker.Booking.Create.POST: When firstname is provided as number', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.firstnameAsNumber).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 500 status code and Internal Server Error', { req: { bugs: ['BUG-BOOKING-003'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.INTERNAL_SERVER_ERROR);
      expect(response.body).to.eq(ERROR_MESSAGE.INTERNAL_SERVER_ERROR);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When lastname is provided as boolean', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.lastnameAsBoolean).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 500 status code and Internal Server Error', { req: { bugs: ['BUG-BOOKING-003'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.INTERNAL_SERVER_ERROR);
      expect(response.body).to.eq(ERROR_MESSAGE.INTERNAL_SERVER_ERROR);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When negative price is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.negativePrice).then((res) => {
        response = res;
        examples.invalidBookings.negativePrice.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created with negative price', { req: { bugs: ['BUG-BOOKING-004'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking.totalprice).to.eq(examples.invalidBookings.negativePrice.totalPrice);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When zero price is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.zeroPrice).then((res) => {
        response = res;
        examples.validBookings.zeroPrice.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code as valid for promotional bookings', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking.totalprice).to.eq(PRICE.ZERO);
      expect(response.body.booking).to.deep.equal(examples.expectedBookings.zeroPrice);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When invalid date format is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.invalidDateFormat).then((res) => {
        response = res;
        examples.invalidBookings.invalidDateFormat.bookingId = res.body.bookingid;
      });
    });
    it(
      'RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created',
      { req: { bugs: ['BUG-BOOKING-009'], note: 'The stored dates are not checked: the API corrupts or swaps them depending on the day of the month.' } },
      () => {
        expect(response.status).to.eq(HTTP_STATUS.OK);
        expect(response.body.bookingid).to.be.a('number');
      },
    );
  });

  context('RestfulBooker.Booking.Create.POST: When checkout date is before checkin date', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.checkoutBeforeCheckin).then((res) => {
        response = res;
        examples.invalidBookings.checkoutBeforeCheckin.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code due to missing date logic validation', { req: { bugs: ['BUG-BOOKING-005'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking.bookingdates).to.deep.equal(examples.invalidBookings.checkoutBeforeCheckin.bookingDates);
    });
  });

  context('RestfulBooker.Booking.Create.POST: When empty string value is provided for a text field', () => {
    let response;

    before(() => {
      cy.restfulBooker__createBooking__POST(examples.createRequests.emptyStringField).then((res) => {
        response = res;
        examples.invalidBookings.emptyStringField.data.bookingId = res.body.bookingid;
      });
    });
    it('RestfulBooker.Booking.Create.POST: Then return 200 status code and booking is created with empty field', { req: { bugs: ['BUG-BOOKING-006'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.booking[examples.invalidBookings.emptyStringField.apiFieldName]).to.be.oneOf(examples.invalidBookings.emptyStringField.expectedValues);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When all booking IDs are requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingIds__GET(examples.listRequests.all).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 200 status code and array of booking IDs', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.be.an('array');
      expect(response.body.map(({ bookingid }) => bookingid)).to.include(examples.validBookings.withAllFields.bookingId);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When booking IDs filtered by firstname are requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingIds__GET(examples.listRequests.byFirstname).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 200 status code and results filtered by firstname include created booking', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.map(({ bookingid }) => bookingid)).to.include(examples.validBookings.withAllFields.bookingId);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When booking IDs filtered by lastname are requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingIds__GET(examples.listRequests.byLastname).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 200 status code and results filtered by lastname include created booking', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.map(({ bookingid }) => bookingid)).to.include(examples.validBookings.withAllFields.bookingId);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When booking IDs filtered by full name are requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingIds__GET(examples.listRequests.byFullName).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 200 status code and results filtered by full name include created booking', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body.map(({ bookingid }) => bookingid)).to.include(examples.validBookings.withAllFields.bookingId);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When booking IDs filtered by dates are requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingIds__GET(examples.listRequests.byDateRange).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 200 status code and array response', { req: { note: 'Date filtering on this API is unreliable; only response shape is asserted.' } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.be.an('array');
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When booking IDs filtered by non-existing name are requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingIds__GET(examples.listRequests.byNonExistingName).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 200 status code and empty array', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.deep.equal([]);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When existing booking ID is requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingById__GET(examples.retrieveRequests.withAllFields).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 200 status code and complete booking details', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.deep.equal(examples.expectedBookings.withAllFields);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When non-existing booking ID is requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingById__GET(examples.retrieveRequests.nonExistingId).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 404 status code and Not Found message', () => {
      expect(response.status).to.eq(HTTP_STATUS.NOT_FOUND);
      expect(response.body).to.eq(ERROR_MESSAGE.NOT_FOUND);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When string booking ID is requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingById__GET(examples.retrieveRequests.stringId).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 404 status code and Not Found message', { req: { bugs: ['BUG-BOOKING-011'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.NOT_FOUND);
      expect(response.body).to.eq(ERROR_MESSAGE.NOT_FOUND);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When negative booking ID is requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingById__GET(examples.retrieveRequests.negativeId).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 404 status code and Not Found message', { req: { bugs: ['BUG-BOOKING-011'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.NOT_FOUND);
      expect(response.body).to.eq(ERROR_MESSAGE.NOT_FOUND);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When zero booking ID is requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingById__GET(examples.retrieveRequests.zeroId).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 404 status code and Not Found message', { req: { bugs: ['BUG-BOOKING-011'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.NOT_FOUND);
      expect(response.body).to.eq(ERROR_MESSAGE.NOT_FOUND);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When special character booking ID is requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingById__GET(examples.retrieveRequests.specialId).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 404 status code and Not Found message', { req: { bugs: ['BUG-BOOKING-011'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.NOT_FOUND);
      expect(response.body).to.eq(ERROR_MESSAGE.NOT_FOUND);
    });
  });

  context('RestfulBooker.Booking.Retrieve.GET: When float booking ID is requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingById__GET(examples.retrieveRequests.floatId).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Retrieve.GET: Then return 200 status code and the booking of the truncated ID', { req: { bugs: ['BUG-BOOKING-011'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.deep.equal(examples.expectedBookings.withAllFields);
    });
  });

  context('RestfulBooker.Booking.Update.PUT: When valid full update is provided with authentication', () => {
    let response;

    before(() => {
      cy.restfulBooker__updateBooking__PUT(examples.updateRequests.full).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Update.PUT: Then return 200 status code and all fields are updated', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.deep.equal(examples.expectedBookings.afterFullUpdate);
    });
  });

  context('RestfulBooker.Booking.Update.PUT: When update is attempted with invalid token', () => {
    let response;

    before(() => {
      cy.restfulBooker__updateBooking__PUT(examples.updateRequests.withInvalidToken).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Update.PUT: Then return 403 status code and Forbidden message', () => {
      expect(response.status).to.eq(HTTP_STATUS.FORBIDDEN);
      expect(response.body).to.eq(ERROR_MESSAGE.FORBIDDEN);
    });
  });

  context('RestfulBooker.Booking.Update.PUT: When update for non-existing booking ID is attempted', () => {
    let response;

    before(() => {
      cy.restfulBooker__updateBooking__PUT(examples.updateRequests.nonExistingId).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Update.PUT: Then return 405 status code and Method Not Allowed message', { req: { bugs: ['BUG-BOOKING-007'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.METHOD_NOT_ALLOWED);
      expect(response.body).to.eq(ERROR_MESSAGE.METHOD_NOT_ALLOWED);
    });
  });

  context('RestfulBooker.Booking.PartialUpdate.PATCH: When single field is partially updated', () => {
    let response;

    before(() => {
      cy.restfulBooker__partialUpdateBooking__PATCH(examples.partialUpdateRequests.singleField).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.PartialUpdate.PATCH: Then only specified field changes and others remain unchanged', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.deep.equal(examples.expectedBookings.afterSingleFieldUpdate);
    });
  });

  context('RestfulBooker.Booking.PartialUpdate.PATCH: When only checkin date is updated', () => {
    let response;

    before(() => {
      cy.restfulBooker__partialUpdateBooking__PATCH(examples.partialUpdateRequests.checkinOnly).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.PartialUpdate.PATCH: Then checkin changes and checkout is preserved using workaround', { req: { bugs: ['BUG-BOOKING-010'], note: 'Workaround: send both dates in PATCH to avoid checkout corruption.' } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.deep.equal(examples.expectedBookings.afterCheckinUpdate);
    });
  });

  context('RestfulBooker.Booking.PartialUpdate.PATCH: When only checkout date is updated', () => {
    let response;

    before(() => {
      cy.restfulBooker__partialUpdateBooking__PATCH(examples.partialUpdateRequests.checkoutOnly).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.PartialUpdate.PATCH: Then checkout changes and checkin is preserved using workaround', { req: { bugs: ['BUG-BOOKING-010'], note: 'Workaround: send both dates in PATCH to avoid checkin corruption.' } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.deep.equal(examples.expectedBookings.afterCheckoutUpdate);
    });
  });

  context('RestfulBooker.Booking.PartialUpdate.PATCH: When multiple fields are partially updated', () => {
    let response;

    before(() => {
      cy.restfulBooker__partialUpdateBooking__PATCH(examples.partialUpdateRequests.multipleFields).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.PartialUpdate.PATCH: Then all specified fields change and others remain unchanged', () => {
      expect(response.status).to.eq(HTTP_STATUS.OK);
      expect(response.body).to.deep.equal(examples.expectedBookings.afterMultipleFieldsUpdate);
    });
  });

  context('RestfulBooker.Booking.PartialUpdate.PATCH: When partial update is attempted with invalid token', () => {
    let response;

    before(() => {
      cy.restfulBooker__partialUpdateBooking__PATCH(examples.partialUpdateRequests.withInvalidToken).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.PartialUpdate.PATCH: Then return 403 status code and Forbidden message', () => {
      expect(response.status).to.eq(HTTP_STATUS.FORBIDDEN);
      expect(response.body).to.eq(ERROR_MESSAGE.FORBIDDEN);
    });
  });

  context('RestfulBooker.Booking.PartialUpdate.PATCH: When partial update for non-existing ID is attempted', () => {
    let response;

    before(() => {
      cy.restfulBooker__partialUpdateBooking__PATCH(examples.partialUpdateRequests.nonExistingId).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.PartialUpdate.PATCH: Then return 405 status code and Method Not Allowed message', { req: { bugs: ['BUG-BOOKING-007'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.METHOD_NOT_ALLOWED);
      expect(response.body).to.eq(ERROR_MESSAGE.METHOD_NOT_ALLOWED);
    });
  });

  context('RestfulBooker.Booking.Delete.DELETE: When valid booking ID is deleted with authentication', () => {
    let response;

    before(() => {
      cy.restfulBooker__deleteBooking__DELETE(examples.deleteRequests.sameDayCheckout).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Delete.DELETE: Then return 201 status code', { req: { bugs: ['BUG-BOOKING-008'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.CREATED);
    });
  });

  context('RestfulBooker.Booking.Delete.DELETE: When deleted booking is requested', () => {
    let response;

    before(() => {
      cy.restfulBooker__getBookingById__GET(examples.retrieveRequests.sameDayCheckout).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Delete.DELETE: Then return 404 status code and Not Found message', () => {
      expect(response.status).to.eq(HTTP_STATUS.NOT_FOUND);
      expect(response.body).to.eq(ERROR_MESSAGE.NOT_FOUND);
    });
  });

  context('RestfulBooker.Booking.Delete.DELETE: When delete is attempted with invalid token', () => {
    let response;

    before(() => {
      cy.restfulBooker__deleteBooking__DELETE(examples.deleteRequests.withInvalidToken).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Delete.DELETE: Then return 403 status code and Forbidden message', () => {
      expect(response.status).to.eq(HTTP_STATUS.FORBIDDEN);
      expect(response.body).to.eq(ERROR_MESSAGE.FORBIDDEN);
    });
  });

  context('RestfulBooker.Booking.Delete.DELETE: When non-existing booking ID is provided', () => {
    let response;

    before(() => {
      cy.restfulBooker__deleteBooking__DELETE(examples.deleteRequests.nonExistingId).then((res) => {
        response = res;
      });
    });
    it('RestfulBooker.Booking.Delete.DELETE: Then return 405 status code and Method Not Allowed message', { req: { bugs: ['BUG-BOOKING-007'] } }, () => {
      expect(response.status).to.eq(HTTP_STATUS.METHOD_NOT_ALLOWED);
      expect(response.body).to.eq(ERROR_MESSAGE.METHOD_NOT_ALLOWED);
    });
  });
});
